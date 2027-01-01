// Faces, drawn pixel by pixel on the front of the head: eyes with lids, whites and a catch light, brows, nose, blush and
// mouth. There is a small set for figures, a finer one for portraits and a plain one for a distant crowd.
import { hash, ink, luma, mix, tone } from '../fish/raster';
import type { Person, Pose } from './person';
import { type Paint, raw } from './solids';

export type Mood = 'calm' | 'happy' | 'grumpy' | 'cheer' | 'sad';

/**
 * L lash, W white, P pupil, I iris, i lit iris, h catch light, s lid shade, B brow, m mouth, l lip, t teeth, n nose shade, o nose light.
 * Left eye as seen; the right one is its mirror, apart from the catch light.
 */
type Key = 'L' | 'W' | 'P' | 'I' | 'i' | 'h' | 's' | 'B' | 'm' | 'l' | 't' | 'n' | 'o' | 'b';
type Art = string[];
interface FaceSet { eye: Art; lash: Art; oldEye: Art; shut: Art; joy: Art; brow: Record<Mood, Art>; mouth: Record<Mood, [Art, Art]>; nose: Art; blush: Art; at: { eye: [number, number]; brow: [number, number]; nose: number; mouth: number; blush: [number, number] } }

/** `at` is in pixels: half the gap between the eyes, then rows from the top of the frame. */
const SMALL: FaceSet = {
  eye: ['LLLL', 'WhPW', 'WPPW', 'WPIW', '.Ii.'], lash: ['LLLL.', '.WhPW', '.WPPW', '.WPIW', '..Ii.'], oldEye: ['.ss.', 'LLLL', 'WPPW', '.ss.'], shut: ['....', '....', '....', 'LLLL', '.ss.'], joy: ['....', '....', '.LL.', 'L..L'],
  brow: { calm: ['BBBB'], happy: ['.BBB', 'B...'], cheer: ['.BBB', 'B...'], grumpy: ['BB..', '.BBB'], sad: ['..BB', 'BB..'] },
  mouth: {
    calm: [['.mmm', '....'], ['mllm', '.ll.']], happy: [['m..m', '.mm.'], ['m..m', '.ll.']], cheer: [['mmmm', 'mttm', '.ll.'], ['mmmm', 'mttm', '.ll.']],
    grumpy: [['.mm.', 'm..m'], ['.mm.', 'm..m']], sad: [['.mm.', 'm..m'], ['.ll.', 'm..m']],
  },
  nose: ['on', 'nn'], blush: ['bbb', '.bb'],
  at: { eye: [3, 15], brow: [3, 12], nose: 20, mouth: 22, blush: [6, 20] },
};
/** For a crowd farther off, one and a half pixels to the unit. */
const TINY: FaceSet = {
  eye: ['LL', 'PW', 'PW'], lash: ['LL', 'PW', 'PW'], oldEye: ['..', 'LL', 'PP'], shut: ['..', '..', 'LL'], joy: ['..', 'LL', '.L'],
  brow: { calm: ['BB'], happy: ['BB'], cheer: ['BB'], grumpy: ['BB'], sad: ['BB'] },
  mouth: { calm: [['mm'], ['ll']], happy: [['mm'], ['ll']], cheer: [['mm', 'tt'], ['mm', 'tt']], grumpy: [['mm'], ['ll']], sad: [['mm'], ['ll']] },
  nose: ['n'], blush: ['bb'],
  at: { eye: [3, 11], brow: [3, 9], nose: 14, mouth: 16, blush: [4, 15] },
};
const LARGE: FaceSet = {
  eye: ['..LLLLL.', '.LLLLLLL', 'LLsPPPPs', 'LWhhPPPW', 'LWhhPPPW', '.WPPPPIW', '.WIPPiIW', '..IiiiI.', '..sssss.'],
  lash: ['L..LLLLL.', 'LLLLLLLLL', '.LLsPPPPs', '..WhhPPPW', '..WhhPPPW', '..WPPPPIW', '..WIPPiIW', '...IiiiI.', '...sssss.'],
  oldEye: ['.ssssss.', 's......s', '.LLLLLL.', 'LLPPPPLL', '..PhPP..', '.ssssss.'], shut: ['........', '........', '........', '........', 'L......L', 'LLLLLLLL', '.LLLLLL.', '..ssss..'],
  joy: ['........', '........', '..LLLL..', '.LLLLLL.', 'LL....LL', 'L......L'],
  brow: {
    calm: ['.BBBBBBB', 'BBBBBBBB', 'BB......'], happy: ['...BBBB.', '.BBBBBBB', 'BBB....B'], cheer: ['...BBBB.', '.BBBBBBB', 'BBB....B'],
    grumpy: ['BBB.....', 'BBBBBB..', '..BBBBBB', '.....BBB'], sad: ['.....BBB', '..BBBBBB', 'BBBBB...'],
  },
  mouth: {
    calm: [['m.....m', '.mmmmm.', '..sss..'], ['.ll.ll.', 'mmmmmmm', '.lllll.', '..sss..']],
    happy: [['m......m', 'mm....mm', '.mmmmmm.', '...ss...'], ['m......m', 'mmllllmm', '.mmmmmm.', '..llll..']],
    cheer: [['mmmmmmmm', 'mttttttm', 'mttttttm', '.mllllm.', '..mmmm..'], ['mmmmmmmm', 'mttttttm', 'mttttttm', '.mllllm.', '..mmmm..']],
    grumpy: [['..mmmm..', '.mmmmmm.', 'mm....mm'], ['..mmmm..', '.mmmmmm.', 'mm....mm']], sad: [['..mmmm..', 'mmm..mmm'], ['..mmmm..', 'mmllllmm']],
  },
  nose: ['.o..', '.oon', '.oon', 'nnnn'], blush: ['.bbbb.', 'bbbbbb', '.bbbb.'],
  at: { eye: [5, 30], brow: [5, 24], nose: 38, mouth: 44, blush: [12, 40] },
};

/** The head's paint: skin with the face drawn on it. `cx` is the middle of the head and `up` how far the breath has lowered it. */
export function face(p: Person, pose: Pose, cx: number, up: number, density: number): Paint {
  if (density < 1.2) return p.skin; // too far off for features
  const set = density >= 4 ? LARGE : density >= 2 ? SMALL : TINY, unit = density >= 4 ? 4 : density >= 2 ? 2 : density, big = unit === 4, tiny = unit < 2, mood = pose.mood ?? p.mood ?? 'happy', female = p.body === 'female', skin = p.skin;
  const dark = luma(skin) < 0.36, line = mix(ink(skin), 0x1a1020, 0.55), warm = mix(skin, 0xff5a5a, dark ? 0.24 : 0.3), lips = mix(skin, 0xc83a4a, female ? 0.52 : 0.26), iris = p.eyes ?? 0x5a3a22;
  const colors: Record<Key, number> = {
    L: 0x1c1426, W: 0xfdf8f2, P: mix(iris, 0x120c18, 0.72), I: iris, i: tone(iris, 2), h: 0xffffff, s: tone(skin, -1), B: p.brows ?? mix(p.hair.color, 0x1c1426, luma(p.hair.color) > 0.5 ? 0.3 : 0.12),
    m: mix(line, 0x8a2a34, 0.35), l: lips, t: 0xfffaf2, n: tone(skin, -1), o: tone(skin, 2), b: warm,
  };
  const px = new Map<number, number>(), put = (x: number, y: number, k: string) => { if (k !== '.') px.set((y + 64) * 256 + x + 128, colors[k as Key]); };
  const art = (a: Art, x: number, y: number, flip = false) => a.forEach((row, j) => { for (let i = 0; i < row.length; i++) put(x + i, y + j, row[flip ? row.length - 1 - i : i]); });
  const joyful = mood === 'cheer', shut = pose.blink, shades = p.glasses?.kind === 'shades';
  const at = set.at;
  art(set.blush, -at.blush[0] - set.blush[0].length, at.blush[1]); art(set.blush, at.blush[0], at.blush[1], true);
  if (p.freckles && !tiny) for (const [x, y] of [[-8, 0], [-6, 1], [6, 1], [8, 0], [-5, -1], [5, -1]]) put(Math.round((x * unit) / 2), at.blush[1] + y, 's');
  const eye = shut ? set.shut : joyful ? set.joy : p.old ? set.oldEye : female ? set.lash : set.eye, drop = p.old && !shut && !joyful && big ? 1 : 0;
  art(eye, -at.eye[0] - eye[0].length, at.eye[1] + drop); art(eye, at.eye[0], at.eye[1] + drop, true);
  // The light comes from one side, so both catch lights sit on it.
  if (!tiny && !shut && !joyful && !p.old) { const row = at.eye[1] + (big ? 3 : 1), n = big ? 2 : 1, x0 = at.eye[0] + 1; for (let j = 0; j < n; j++) { for (let i = 0; i < n * 2; i++) put(x0 + i, row + j, i < n ? 'h' : 'P'); } }
  const brow = set.brow[mood]; art(brow, -at.brow[0] - brow[0].length, at.brow[1]); art(brow, at.brow[0], at.brow[1], true);
  if (female && !big && !tiny) { px.delete((at.brow[1] + 64) * 256 + 128 - at.brow[0] - 1); px.delete((at.brow[1] + 64) * 256 + 128 + at.brow[0]); }
  art(set.nose, big ? -2 : tiny ? 0 : -1, at.nose); const mouth = set.mouth[mood][female ? 1 : 0]; art(mouth, -Math.round(mouth[0].length / 2), at.mouth);
  if (p.old && !tiny) for (const s of [-1, 1]) for (let k = 0; k < (big ? 4 : 2); k++) put(s * ((big ? 9 : 4) + (k >> 1)) - (s < 0 ? 1 : 0), at.nose + 1 + k, 's');
  if (p.glasses) {
    const g = p.glasses, w = big ? 11 : tiny ? 4 : 6, h = big ? 11 : tiny ? 4 : 6, x0 = big ? 3 : tiny ? 2 : 1, y0 = at.eye[1] - 1, rim = g.color;
    for (const s of [-1, 1]) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const edge = i === 0 || j === 0 || i === w - 1 || j === h - 1, corner = (i === 0 || i === w - 1) && (j === 0 || j === h - 1); if (corner && g.kind !== 'square') continue;
      const x = s < 0 ? -x0 - 1 - i : x0 + i, key = (y0 + j + 64) * 256 + x + 128;
      if (shades) px.set(key, edge ? mix(rim, 0x120c18, 0.4) : i + j < w * 0.62 && i + j > w * 0.3 ? 0x7a90b0 : 0x2a2c40);
      else if (edge) px.set(key, j === 0 ? tone(rim, 1) : rim); else if (!px.has(key)) px.set(key, mix(skin, 0xeaf6fa, 0.3));
    }
    for (let i = -x0; i < x0; i++) px.set((y0 + (big ? 4 : tiny ? 1 : 2) + 64) * 256 + i + 128, rim);
  }
  const shift = Math.round(pose.look * unit * 0.75), lower = Math.round(up * unit);
  return (x, y) => {
    const c = px.get((Math.floor(y * unit) - lower + 64) * 256 + Math.floor((x - cx) * unit) - shift + 128);
    return c === undefined ? (p.old && y - up < 6.2 && Math.floor((y - up) * 2) % 3 === 0 && Math.abs(x - cx) < 3 && hash(Math.floor(x), 1) > 0.2 ? mix(skin, tone(skin, -1), 0.5) : skin) : raw(c);
  };
}
