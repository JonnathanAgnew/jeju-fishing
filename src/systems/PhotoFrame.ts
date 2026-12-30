// The rules of Photo Mode, without a screen: where the frame may go, what a photo is called, and which photos an album shows.
import { ALBUM, CAPTION_MAX, ELSEWHERE, NO_PHOTOS, PICTURE, PLACE_NAMES, SWING_MAX, ZOOMS } from '../config/photoData';
import type { OldBox } from '../state/GameState';

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** The part of the frozen picture in the frame: its top left corner in picture pixels, and how far it is zoomed. */
export interface Frame { x: number; y: number; zoom: number }

export const FULL_FRAME: Frame = { x: 0, y: 0, zoom: 1 };
export const frameSize = (zoom: number): { w: number; h: number } => ({ w: PICTURE.w / zoom, h: PICTURE.h / zoom });

/** The nearest frame that has no edge of the world in it, on whole pixels. */
export function clampFrame(f: Frame): Frame {
  const zoom = ZOOMS.reduce<number>((best, z) => (Math.abs(z - f.zoom) < Math.abs(best - f.zoom) ? z : best), ZOOMS[0]), { w, h } = frameSize(zoom);
  return { x: clamp(Math.round(f.x) || 0, 0, PICTURE.w - w), y: clamp(Math.round(f.y) || 0, 0, PICTURE.h - h), zoom };
}
/** Slide the frame by a distance on the picture as it is seen, so a drag keeps up with the pointer at every zoom. */
export const moveFrame = (f: Frame, dx: number, dy: number): Frame => clampFrame({ ...f, x: f.x + dx / f.zoom, y: f.y + dy / f.zoom });
/** One step in or out, holding still the point at (u, v), 0-1 across the frame. */
export function zoomFrame(f: Frame, steps: number, u = 0.5, v = 0.5): Frame {
  const i = clamp(ZOOMS.indexOf(f.zoom as (typeof ZOOMS)[number]) + Math.sign(steps), 0, ZOOMS.length - 1);
  const was = frameSize(f.zoom), now = frameSize(ZOOMS[i]);
  return clampFrame({ x: f.x + (was.w - now.w) * u, y: f.y + (was.h - now.h) * v, zoom: ZOOMS[i] });
}
export const clampSwing = (degrees: number): number => clamp(degrees || 0, -SWING_MAX, SWING_MAX);

// ---------- words ----------
/** One line of at most CAPTION_MAX characters. An emoji counts as one and is never cut in half. */
export const cutCaption = (raw: string): string => [...raw.replace(/\s+/g, ' ').trimStart()].slice(0, CAPTION_MAX).join('');
export const defaultCaption = (scene: string, day: number): string => cutCaption(`${PLACE_NAMES[scene] ?? ELSEWHERE}, Day ${day}`);
/** `nth` counts the photos of that day, from 1. */
export const photoFileName = (day: number, nth: number): string => `jeju-day-${day}${nth > 1 ? `-${nth}` : ''}.png`;

// ---------- who may take one, and who sees it ----------
export const allowsPhotos = (scene: string): boolean => !NO_PHOTOS.includes(scene);

/** Group 2 waits for a save that has been all the way; group 1 is for everyone. */
export type PhotoGroup = 1 | 2;
export interface AlbumEntry { id: number; day: number; group: PhotoGroup }

export const groupFor = (box: OldBox): PhotoGroup => (box === 'shut' ? 1 : 2);
/** The photos this save's album holds, newest first. Nothing says how many it leaves out. */
export const albumFor = <T extends AlbumEntry>(photos: readonly T[], box: OldBox): T[] =>
  photos.filter((p) => p.group === 1 || box === 'sailed').sort((a, b) => b.id - a.id);
/** Would a new photo have to take another's place? One this save can't see yet never asks. */
export const mustReplace = (photos: readonly AlbumEntry[], box: OldBox): boolean =>
  (groupFor(box) === 1 || box === 'sailed') && albumFor(photos, box).length >= ALBUM.max;
/** Which of its day's photos this is, counting only the ones that show. */
export const nthOfDay = (shown: readonly AlbumEntry[], photo: AlbumEntry): number =>
  1 + shown.filter((p) => p.day === photo.day && p.id < photo.id).length;

export const albumPages = (count: number): number => Math.max(1, Math.ceil(count / ALBUM.perPage));
export const albumPage = <T>(shown: readonly T[], page: number): T[] => shown.slice(page * ALBUM.perPage, (page + 1) * ALBUM.perPage);
