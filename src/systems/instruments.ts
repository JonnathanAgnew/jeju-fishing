// The built-in band: each instrument draws one note as a waveform, which the player keeps and reuses.
import type { Voice } from '../config/musicScores';

export const NOTE_RATE = 22050;
const TAU = Math.PI * 2;
/** How long a note rings if nobody stops it, in seconds. */
const RING: Record<Voice, number> = { guitar: 3, bass: 1.8, marimba: 1.4, pad: 6.5, rhodes: 3, accordion: 3.4, bell: 2.2, piano: 5, brush: 0.35, shaker: 0.09, tom: 0.5 };

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** The same noise every time, so a note always sounds alike and the game's own dice stay untouched. */
function noiseMaker(seed: number): () => number {
  let s = (seed * 7919 + 1) >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; };
}

/** Karplus-Strong: a burst of noise circling a string that dulls a little on every pass. */
function plucked(out: Float32Array, midi: number, bright: number, keep: number): void {
  const period = NOTE_RATE / hz(midi) - 0.5, whole = Math.floor(period), part = period - whole, noise = noiseMaker(midi);
  let soft = 0;
  for (let i = 0; i < out.length; i++) {
    if (i <= whole + 1) { soft += (noise() - soft) * bright; out[i] = soft; continue; }
    const at = (d: number) => out[i - whole - d] ?? 0;
    const near = at(0) * (1 - part) + at(1) * part, far = at(1) * (1 - part) + at(2) * part;
    out[i] = keep * 0.5 * (near + far);
  }
}

/** Sine partials as [ratio, level, seconds to fade to a third]. */
function partials(out: Float32Array, midi: number, list: [number, number, number][], attack: number): void {
  for (const [ratio, level, fade] of list) {
    const w = (TAU * hz(midi) * ratio) / NOTE_RATE;
    if (w > Math.PI * 0.9) continue;
    for (let i = 0; i < out.length; i++) out[i] += Math.sin(w * i) * level * Math.exp(-i / (fade * NOTE_RATE)) * Math.min(1, i / (attack * NOTE_RATE));
  }
}

/** A held reed or string tone: a few harmonics, detuned against themselves, with a slow swell. */
function held(out: Float32Array, midi: number, harmonics: number[], detune: number, attack: number): void {
  for (const side of [-detune, detune]) {
    harmonics.forEach((level, n) => {
      const w = (TAU * hz(midi) * (n + 1) * 2 ** (side / 1200)) / NOTE_RATE;
      if (w > Math.PI * 0.9) return;
      for (let i = 0; i < out.length; i++) out[i] += Math.sin(w * i + n) * level;
    });
  }
  const swell = attack * NOTE_RATE;
  for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, i / swell);
}

function hiss(out: Float32Array, midi: number, attack: number, fade: number, high: number): void {
  const noise = noiseMaker(midi + 3);
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const n = noise();
    low += (n - low) * high;
    out[i] = (n - low) * Math.min(1, i / (attack * NOTE_RATE)) * Math.exp(-i / (fade * NOTE_RATE));
  }
}

/** One note, peaking at 1 and fading to nothing by its last sample. */
export function drawNote(voice: Voice, midi: number): Float32Array {
  const out = new Float32Array(Math.round(RING[voice] * NOTE_RATE));
  switch (voice) {
    case 'guitar': plucked(out, midi, 0.35, 0.997); break;
    case 'bass': plucked(out, midi, 0.12, 0.994); break;
    case 'marimba': partials(out, midi, [[1, 1, 0.38], [3.9, 0.28, 0.09], [9.2, 0.08, 0.03]], 0.003); break;
    case 'rhodes': partials(out, midi, [[1, 1, 0.9], [2, 0.16, 0.5], [3, 0.06, 0.3], [14, 0.05, 0.05]], 0.004); break;
    case 'bell': partials(out, midi, [[1, 1, 0.7], [4, 0.2, 0.25], [6.3, 0.07, 0.1]], 0.003); break;
    case 'piano': partials(out, midi, [[1, 1, 1.5], [2.001, 0.45, 1], [3.003, 0.22, 0.7], [4.008, 0.12, 0.45], [5.015, 0.06, 0.3]], 0.006); break;
    case 'pad': held(out, midi, [1, 0.32, 0.14, 0.05], 6, 1.2); break;
    case 'accordion': held(out, midi, [1, 0.55, 0.4, 0.22, 0.14, 0.08], 7, 0.09); break;
    case 'brush': hiss(out, midi, 0.03, 0.09, 0.45); break;
    case 'shaker': hiss(out, midi, 0.012, 0.022, 0.8); break;
    case 'tom': {
      let phase = 0;
      for (let i = 0; i < out.length; i++) { const t = i / NOTE_RATE; phase += (TAU * hz(midi) * (1 + 0.7 * Math.exp(-t * 30))) / NOTE_RATE; out[i] = Math.sin(phase) * Math.exp(-t / 0.13); }
    }
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const tail = Math.min(out.length, Math.round(NOTE_RATE * 0.05));
  for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, (out.length - 1 - i) / tail) / (peak || 1);
  return out;
}
