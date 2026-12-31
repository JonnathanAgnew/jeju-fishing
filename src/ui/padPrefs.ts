// The gamepad's own settings, kept on this device.
import { readPref, writePref } from '../state/SaveSystem';

export type GlyphSet = 'xbox' | 'playstation';
const GLYPHS_KEY = 'jeju-fishing-pad-glyphs', RUMBLE_KEY = 'jeju-fishing-pad-rumble';
const heard = new Set<() => void>();

export const glyphSet = (): GlyphSet => (readPref(GLYPHS_KEY) === 'playstation' ? 'playstation' : 'xbox');
export function setGlyphSet(s: GlyphSet): void { writePref(GLYPHS_KEY, s); for (const fn of [...heard]) fn(); }
/** Called when the glyphs change. Returns an unsubscribe. */
export function onGlyphSet(fn: () => void): () => void { heard.add(fn); return () => { heard.delete(fn); }; }

export const rumbleOn = (): boolean => readPref(RUMBLE_KEY) !== 'off';
export const setRumble = (on: boolean): void => writePref(RUMBLE_KEY, on ? 'on' : 'off');
