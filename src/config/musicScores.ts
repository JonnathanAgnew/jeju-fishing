// The built-in music, one score per track. It plays whenever a track has no recording to play, and its extra layers
// play over a recording too. Pitches are MIDI numbers (60 is middle C).
import type { LayerId, TrackId } from './audioData';

export type Voice = 'guitar' | 'bass' | 'marimba' | 'pad' | 'rhodes' | 'accordion' | 'bell' | 'piano' | 'brush' | 'shaker' | 'tom';

/** [beat, chord tone, beats long, volume]. Tones count up from the chord's lowest note; past the top they repeat an octave up. */
export type Step = [beat: number, tone: number, beats: number, vol?: number];
/** [bar, beat, pitch, beats long]. */
export type Note = [bar: number, beat: number, midi: number, beats: number];

export interface Part {
  voice: Voice;
  vol: number;
  layer?: LayerId;
  /** Added to every pitch. */
  shift?: number;
  /** One bar of steps each, taken in turn. */
  steps?: Step[][];
  line?: Note[];
}
export interface Score { bpm: number; beats: number; chords: number[][]; parts: Part[] }

const repeat = <T>(times: number, items: T[]): T[] => Array.from({ length: times }, () => items).flat();

const D = [50, 57, 62, 66, 69], BM7 = [47, 54, 57, 62, 66], GMAJ7 = [43, 55, 59, 62, 66], A7SUS = [45, 52, 57, 62, 64], EM7 = [40, 55, 59, 62, 67], A7DOM = [45, 52, 55, 61, 64];
const G = [43, 50, 59, 62, 67], C = [48, 52, 60, 64, 67], AM7 = [45, 52, 60, 64, 67], D7 = [50, 54, 60, 66, 69], EM = [40, 52, 59, 64, 67], CADD9 = [48, 55, 62, 64, 67];
const F9 = [41, 53, 57, 60, 64, 67], AM9 = [45, 52, 60, 64, 67, 71], C9 = [48, 55, 59, 62, 64, 67], G6 = [43, 55, 59, 62, 64, 67];
const FM7 = [41, 57, 60, 64, 67], EM7J = [40, 55, 59, 62, 66], DM9 = [38, 57, 60, 65, 64], G13 = [43, 53, 57, 59, 64], CM9 = [36, 55, 59, 62, 64], A7 = [45, 55, 58, 61, 65];
const DB = [37, 49, 56, 60, 65], BBM = [34, 49, 53, 56, 61], GB = [30, 46, 53, 56, 58], AB = [32, 48, 51, 56, 60], FM = [29, 48, 53, 56, 60];

const NIGHT = { beats: 4, bpm: 76 };

export const SCORES: Record<TrackId, Score> = {
  title: {
    bpm: 66, beats: 4,
    chords: [D, BM7, GMAJ7, A7SUS, D, EM7, GMAJ7, A7SUS, BM7, GMAJ7, D, A7SUS, GMAJ7, A7DOM, D, D],
    parts: [
      { voice: 'guitar', vol: 0.5, steps: [
        [[0, 0, 4, 1], [0.5, 1, 3], [1, 2, 3], [1.5, 3, 2], [2.5, 4, 1.5], [3, 2, 1]],
        [[0, 0, 4, 1], [1, 2, 3], [1.5, 3, 2], [2, 4, 2], [3, 3, 1]],
      ] },
      { voice: 'guitar', vol: 0.62, line: [
        [4, 0, 78, 1.5], [4, 2, 76, 1], [4, 3, 74, 1], [5, 0, 71, 3], [6, 1, 74, 1], [6, 2, 76, 1], [6, 3, 78, 1], [7, 0, 76, 3.5],
        [8, 0, 78, 1.5], [8, 2, 81, 1.5], [9, 0, 79, 2], [9, 2.5, 78, 1], [10, 0, 76, 1], [10, 1, 74, 2.5], [11, 1, 69, 2.5],
        [12, 0, 71, 1.5], [12, 2, 74, 1.5], [13, 0, 73, 3], [14, 0, 74, 4],
      ] },
    ],
  },
  harbor: {
    bpm: 96, beats: 3,
    chords: [G, EM, C, D7, G, EM, AM7, D7, C, G, AM7, EM, C, G, D7, G, C, D7, EM, C, G, D7, G, G, C, D7, G, G],
    parts: [
      { voice: 'guitar', vol: 0.44, steps: [[[0, 0, 2.5, 1], [1, 2, 1], [1, 3, 1], [2, 2, 1], [2, 4, 1]], [[0, 1, 2.5, 1], [1, 2, 1], [1, 3, 1], [2, 3, 0.5], [2.5, 4, 0.5]]] },
      { voice: 'brush', vol: 0.32, steps: [[[0, 0, 0.4, 0.5], [1, 0, 0.3], [2, 0, 0.3], [2.5, 0, 0.2, 0.5]]] },
      { voice: 'accordion', vol: 0.21, line: [
        [4, 0, 74, 2], [4, 2, 76, 1], [5, 0, 79, 3], [6, 0, 76, 2], [6, 2, 74, 1], [7, 0, 72, 2.8],
        [8, 0, 76, 2], [8, 2, 79, 1], [9, 0, 74, 3], [10, 0, 72, 1], [10, 1, 74, 1], [10, 2, 76, 1], [11, 0, 71, 2.8],
        [16, 0, 79, 2], [16, 2, 78, 1], [17, 0, 76, 1.5], [17, 1.5, 74, 1.5], [18, 0, 71, 3], [19, 0, 72, 2], [19, 2, 76, 1],
        [20, 0, 74, 3], [21, 0, 72, 1.5], [21, 1.5, 69, 1.5], [22, 0, 67, 5],
      ] },
    ],
  },
  fishing: {
    bpm: 84, beats: 4,
    chords: repeat(2, [F9, F9, AM9, AM9, C9, C9, G6, G6, F9, F9]),
    parts: [
      { voice: 'pad', vol: 0.14, steps: [[[0, 1, 8], [0, 3, 8], [0, 4, 8]], []] },
      { voice: 'marimba', vol: 0.34, shift: 12, steps: [
        [[0, 1, 1, 1], [0.75, 3, 1], [1.5, 4, 1], [2.5, 2, 1], [3.25, 3, 1]],
        [[0, 2, 1], [1, 4, 1, 1], [1.75, 3, 1], [3, 5, 1]],
        [[0.5, 3, 1], [1.25, 4, 1], [2, 5, 1, 1], [3, 2, 1]],
      ] },
      { voice: 'tom', vol: 0.51, layer: 'fight', steps: [
        [[0, 0, 0.5, 1], [0.75, 0, 0.5], [1.5, 1, 0.5], [2, 0, 0.5, 1], [2.75, 0, 0.5], [3.25, 1, 0.5], [3.5, 1, 0.5]],
        [[0, 0, 0.5, 1], [0.75, 0, 0.5], [1.5, 1, 0.5], [2.25, 0, 0.5], [2.5, 0, 0.5, 1], [3, 1, 0.5], [3.5, 2, 0.5]],
      ] },
      { voice: 'shaker', vol: 0.26, layer: 'fight', steps: [[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((b): Step => [b, 0, 0.1, b % 1 ? 0.5 : 1])] },
    ],
  },
  grill: {
    bpm: 80, beats: 4,
    chords: repeat(2, [DM9, G13, CM9, A7, DM9, G13, EM7J, A7]),
    parts: [
      { voice: 'bass', vol: 0.45, steps: [[[0, 0, 1.4, 1], [1.66, 0, 0.4], [2, 1, 1.4]], [[0, 0, 1], [1, 1, 0.9], [2, 0, 1.3], [3.66, 1, 0.3]]] },
      { voice: 'brush', vol: 0.23, steps: [[[0, 0, 0.5, 0.4], [1, 0, 0.3, 1], [1.66, 0, 0.2, 0.4], [2, 0, 0.5, 0.4], [3, 0, 0.3, 1], [3.66, 0, 0.2, 0.4]]] },
      { voice: 'rhodes', vol: 0.19, shift: 12, steps: [
        [[0.66, 1, 2], [0.66, 2, 2], [0.66, 3, 2], [0.66, 4, 2]],
        [[0, 1, 1.2], [0, 2, 1.2], [0, 3, 1.2], [2.66, 2, 1.2], [2.66, 3, 1.2], [2.66, 4, 1.2]],
      ] },
      { voice: 'bell', vol: 0.22, layer: 'melody', line: [0, 8].flatMap((at): Note[] => [
        [at, 0, 81, 1], [at, 1.66, 79, 0.5], [at, 2, 77, 1.5], [at + 1, 0.66, 76, 1], [at + 1, 2, 74, 2], [at + 2, 0, 76, 1], [at + 2, 1.66, 79, 2],
        [at + 3, 0.66, 77, 0.6], [at + 3, 1.66, 76, 0.5], [at + 3, 2, 73, 1.5], [at + 4, 0, 74, 1.5], [at + 4, 2, 77, 1], [at + 4, 3, 81, 1],
        [at + 5, 0, 83, 1.5], [at + 5, 2, 81, 1.5], [at + 6, 0, 79, 1], [at + 6, 1.66, 78, 0.5], [at + 6, 2, 74, 2], [at + 7, 1, 73, 2.5],
      ]) },
    ],
  },
  'night-low': {
    ...NIGHT, chords: [AM7, FM7, G, C],
    parts: [
      { voice: 'guitar', vol: 0.47, steps: [[[0, 0, 4, 1], [0.5, 2, 3], [1, 3, 3]]] },
      { voice: 'rhodes', vol: 0.28, line: [[0, 2, 72, 1.5], [1, 0, 69, 2], [2, 0, 67, 1], [2, 1.5, 65, 1.5], [3, 0, 64, 4]] },
    ],
  },
  'night-mid': {
    ...NIGHT, chords: [FM7, G, EM, AM7, CADD9],
    parts: [
      { voice: 'guitar', vol: 0.4, steps: [[[0, 0, 4, 1], [0.5, 1, 3], [1, 2, 3], [1.5, 3, 2]]] },
      { voice: 'rhodes', vol: 0.26, line: [[0, 1, 72, 1], [0, 2, 76, 2], [1, 0, 74, 1.5], [1, 2, 71, 2], [2, 0, 67, 1.5], [2, 2, 71, 1.5], [3, 0, 72, 1.5], [3, 2, 74, 1.5], [4, 0, 76, 4]] },
    ],
  },
  'night-high': {
    ...NIGHT, bpm: 88, chords: [C, FM7, G, AM7, FM7, G, CADD9],
    parts: [
      { voice: 'guitar', vol: 0.36, steps: [[[0, 0, 4, 1], [0.5, 1, 3], [1, 2, 3], [1.5, 3, 2], [2, 4, 2], [3, 3, 1]]] },
      { voice: 'rhodes', vol: 0.22, line: [[0, 0, 67, 1], [0, 1, 72, 1], [0, 2, 76, 2], [1, 0, 79, 1.5], [1, 2, 77, 2], [2, 0, 74, 1], [2, 1, 77, 1], [2, 2, 79, 2], [3, 0, 84, 3], [4, 0, 81, 1.5], [4, 2, 79, 1.5], [5, 0, 77, 1], [5, 1, 79, 1], [5, 2, 83, 2], [6, 0, 84, 4]] },
      { voice: 'bell', vol: 0.13, line: [[3, 1, 88, 1], [6, 0.5, 91, 1], [6, 1, 96, 2]] },
    ],
  },
  piano: {
    bpm: 56, beats: 4,
    chords: [DB, BBM, GB, AB, DB, FM, GB, AB, BBM, GB, DB, AB, GB, AB, DB, DB],
    parts: [
      { voice: 'piano', vol: 0.22, steps: [[[0, 0, 4, 1], [1, 1, 3], [2, 2, 2], [3, 3, 1]], [[0, 0, 4, 1], [1, 2, 3], [2, 3, 2], [2.5, 4, 1.5]]] },
      { voice: 'piano', vol: 0.3, line: [
        [2, 0, 77, 2], [2, 2, 75, 1], [2, 3, 73, 1], [3, 0, 72, 3.5], [4, 0, 68, 1.5], [4, 2, 77, 2], [5, 0, 80, 3], [6, 0, 78, 1.5], [6, 2, 77, 1], [6, 3, 73, 1], [7, 0, 75, 4],
        [8, 0, 77, 2], [8, 2, 80, 2], [9, 0, 82, 3], [10, 0, 80, 1.5], [10, 2, 77, 2], [11, 0, 75, 3.5], [12, 1, 73, 1], [12, 2, 75, 1], [12, 3, 77, 1], [13, 0, 72, 3.5], [14, 0, 73, 6],
      ] },
    ],
  },
};
