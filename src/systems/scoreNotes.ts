// Turns a score into a list of timed notes. No Web Audio here.
import type { LayerId, TrackId } from '../config/audioData';
import { SCORES, type Voice } from '../config/musicScores';

export interface TimedNote { at: number; sec: number; midi: number; vol: number; voice: Voice; layer: 'base' | LayerId }

/** Quieter steps when a score gives no volume of its own. */
const SOFT = 0.75;

export function scoreSeconds(id: TrackId): number {
  const { bpm, beats, chords } = SCORES[id];
  return (chords.length * beats * 60) / bpm;
}

/** One play of a track, in the order the notes start. */
export function scoreNotes(id: TrackId): TimedNote[] {
  const { bpm, beats, chords, parts } = SCORES[id];
  const beat = 60 / bpm;
  const notes: TimedNote[] = [];
  for (const { voice, vol, layer = 'base', shift = 0, steps, line } of parts) {
    const add = (bar: number, on: number, midi: number, long: number, loud: number) => notes.push({ at: (bar * beats + on) * beat, sec: long * beat, midi: midi + shift, vol: vol * loud, voice, layer });
    if (steps) {
      chords.forEach((chord, bar) => {
        for (const [on, tone, long, loud = SOFT] of steps[bar % steps.length]) add(bar, on, chord[tone % chord.length] + 12 * Math.floor(tone / chord.length), long, loud);
      });
    }
    for (const [bar, on, midi, long] of line ?? []) add(bar, on, midi, long, 1);
  }
  return notes.sort((a, b) => a.at - b.at);
}
