// The built-in band stays in tune and clean: nobody listens to it in a test run, so measure it.
import { describe, expect, it } from 'vitest';
import { TRACKS, type TrackId } from '../src/config/audioData';
import type { Voice } from '../src/config/musicScores';
import { drawNote, NOTE_RATE } from '../src/systems/instruments';
import { scoreNotes } from '../src/systems/scoreNotes';

const UNPITCHED: Voice[] = ['brush', 'shaker', 'tom'];
const used = new Map((Object.keys(TRACKS) as TrackId[]).flatMap(scoreNotes).map((n) => [`${n.voice} ${n.midi}`, n]));
const waves = [...used].map(([name, n]) => ({ name, ...n, wave: drawNote(n.voice, n.midi) }));

/** How many cents the wave is off its pitch, from how it lines up with itself some whole cycles later. */
function centsOff(wave: Float32Array, midi: number): number {
  const period = NOTE_RATE / (440 * 2 ** ((midi - 69) / 12)), cycles = Math.max(1, Math.round((0.05 * NOTE_RATE) / period));
  const from = Math.round(0.08 * NOTE_RATE), size = Math.round(0.1 * NOTE_RATE);
  const match = (lag: number) => { let s = 0, e = 0; for (let i = from; i < from + size; i++) { s += wave[i] * wave[i + lag]; e += wave[i + lag] ** 2; } return s / Math.sqrt(e || 1); };
  const mid = period * cycles, reach = period * 0.45;
  let best = 0, score = -Infinity;
  for (let lag = Math.round(mid - reach); lag <= mid + reach; lag++) { const m = match(lag); if (m > score) { score = m; best = lag; } }
  const [a, b, c] = [match(best - 1), score, match(best + 1)], exact = best + (a - c) / (2 * (a - 2 * b + c) || 1);
  return 1200 * Math.log2(mid / exact);
}

describe('the built-in instruments', () => {
  it('draw every note in the scores without clipping, and end in silence', () => {
    expect(waves.length).toBeGreaterThan(80);
    for (const { name, wave } of waves) {
      let peak = 0;
      for (const v of wave) peak = Math.max(peak, Math.abs(v));
      expect(peak, name).toBeCloseTo(1, 2);
      expect(Math.abs(wave[wave.length - 1]), name).toBe(0);
    }
  });
  it('are in tune to within 8 cents', () => {
    const off = waves.filter((w) => !UNPITCHED.includes(w.voice)).map((w) => [w.name, Math.round(centsOff(w.wave, w.midi))] as const).filter(([, c]) => Math.abs(c) > 8);
    expect(off).toEqual([]);
  });
});
