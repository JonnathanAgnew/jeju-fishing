// Hand-painted hulls and the cabin flag, as the save keeps them: one bit for "painted" and RGB555 a pixel, in base64. A
// pixel nobody painted shows the coat underneath. No drawing and no game imports: GameState checks saves with it.
import { FLAG_PIC, HULL_PIC } from '../config/boatCosmeticsData';
import { fromBase64, toBase64 } from './TruckLook';

/** 0xRRGGBB a pixel, or -1 where there is no paint. */
export type PaintPixels = Int32Array;
export interface PicSize { w: number; h: number }

const PAINTED = 0x8000;
const wide = (v: number) => Math.round((v * 255) / 31);
const to555 = (c: number) => (((c >> 19) & 31) << 10) | (((c >> 11) & 31) << 5) | ((c >> 3) & 31);
const from555 = (v: number) => (wide((v >> 10) & 31) << 16) | (wide((v >> 5) & 31) << 8) | wide(v & 31);
/** A color as the save can hold it, so what you paint is what you get back. */
export const saveableColor = (c: number): number => from555(to555(c));

/** Null when nothing is painted: an empty picture isn't worth keeping. */
export function packPixels(px: PaintPixels): string | null {
  if (!px.some((c) => c >= 0)) return null;
  const bytes = new Uint8Array(px.length * 2);
  px.forEach((c, i) => { const v = c < 0 ? 0 : PAINTED | to555(c); bytes[i * 2] = v & 255; bytes[i * 2 + 1] = v >> 8; });
  return toBase64(bytes);
}
/** Null for anything that isn't a whole picture of this size. */
export function unpackPixels(art: unknown, size: PicSize): PaintPixels | null {
  const bytes = fromBase64(art, size.w * size.h * 2);
  return bytes && Int32Array.from({ length: size.w * size.h }, (_, i) => { const v = bytes[i * 2] | (bytes[i * 2 + 1] << 8); return v & PAINTED ? from555(v) : -1; });
}
/** A short name for a picture: the same for the same picture, everywhere it is drawn. */
export function pictureKey(art: string | null): string {
  if (!art) return 'x';
  let n = 0x811c9dc5;
  for (let i = 0; i < art.length; i++) n = Math.imul(n ^ art.charCodeAt(i), 0x01000193) >>> 0;
  return n.toString(16);
}
const sanitizePic = (art: unknown, size: PicSize): string | null => { const px = unpackPixels(art, size); return px && packPixels(px); };

export const sanitizeFlag = (art: unknown): string | null => sanitizePic(art, FLAG_PIC);
/** Each boat level's hull, dropping any that is damaged. */
export function sanitizeBoatArt(raw: unknown, levels: number): Record<number, string> {
  const out: Record<number, string> = {}, from = (raw && typeof raw === 'object' ? raw : {}) as Record<number, unknown>;
  for (let lvl = 1; lvl <= levels; lvl++) { const art = sanitizePic(from[lvl], HULL_PIC); if (art) out[lvl] = art; }
  return out;
}
