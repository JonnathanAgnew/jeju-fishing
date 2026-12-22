// Surfboard Shop (v0.6 Pass 2): board parts, the surfers who order them, stage feel, grading and pay.
// A finished board always pays at least PAY.floor. An average player lands around $70-80 with the tip.
import type { SurfboardDesign } from '../state/GameState';

export type ShapeId = 'shortboard' | 'fish' | 'longboard';
export type DecalId = 'stripe' | 'sunset';
export type FinId = 'single' | 'twin' | 'thruster';

/** len / half: size on the shaping stands in world px. */
export const SHAPES: { id: ShapeId; name: string; len: number; half: number }[] = [
  { id: 'shortboard', name: 'Shortboard', len: 262, half: 25 },
  { id: 'fish', name: 'Fish', len: 222, half: 31 },
  { id: 'longboard', name: 'Longboard', len: 308, half: 27 },
];
export const FINS: { id: FinId; name: string }[] = [
  { id: 'single', name: 'Single fin' },
  { id: 'twin', name: 'Twin fins' },
  { id: 'thruster', name: 'Thruster' },
];
export const DECALS: { id: DecalId; name: string }[] = [
  { id: 'stripe', name: 'Racing stripe' },
  { id: 'sunset', name: 'Sunset decal' },
];
export interface PaintColor { hex: string; name: string; }
export const BASE_COLORS: PaintColor[] = [
  { hex: '#f28a2e', name: 'Tangerine' },
  { hex: '#2fb0a6', name: 'Surf teal' },
  { hex: '#f2cc3c', name: 'Canola' },
  { hex: '#e25a4c', name: 'Coral' },
  { hex: '#2f4f92', name: 'Navy' },
  { hex: '#e67aa4', name: 'Camellia' },
];
export const STRIPE_COLORS: PaintColor[] = [
  { hex: '#f8f4e6', name: 'Shell white' },
  { hex: '#22305e', name: 'Midnight' },
  { hex: '#d9443c', name: 'Buoy red' },
  { hex: '#ffd84a', name: 'Sun yellow' },
  { hex: '#54d0c4', name: 'Lagoon' },
  { hex: '#ff9440', name: 'Orange peel' },
];
/** Stripe colors that read well on each base (order rolls stay within these). */
const PAIRS: Record<string, string[]> = {
  '#f28a2e': ['#f8f4e6', '#22305e', '#54d0c4'],
  '#2fb0a6': ['#f8f4e6', '#22305e', '#ffd84a', '#ff9440'],
  '#f2cc3c': ['#22305e', '#d9443c', '#f8f4e6'],
  '#e25a4c': ['#f8f4e6', '#22305e', '#ffd84a'],
  '#2f4f92': ['#f8f4e6', '#ffd84a', '#ff9440', '#54d0c4'],
  '#e67aa4': ['#f8f4e6', '#22305e', '#ffd84a'],
};

export type SurferLook = 'bora' | 'dol' | 'jun';
export interface Surfer { id: SurferLook; name: string; lines: string[]; happy: string; fine: string; unfinished: string; }
export const SURFERS: Surfer[] = [
  {
    id: 'bora', name: 'Bo-ra',
    lines: ['My last board is somewhere near Busan now.', 'Swell is up at Jungmun. I told my boss I have the flu.'],
    happy: 'I am never telling anyone where I got this.', fine: 'She floats, she turns, she is mine.', unfinished: 'Honestly? My cousin needs a table.',
  },
  {
    id: 'dol', name: 'Uncle Dol',
    lines: ['Sixty-eight years old. Only fell off twice today.', 'The doctor said take it easy. So, a board.'],
    happy: 'Beautiful. My wife will want one too.', fine: 'Good solid board. Like me.', unfinished: 'I have waited longer for worse. I will finish it.',
  },
  {
    id: 'jun', name: 'Jun',
    lines: ['Need a board that makes me look like I can surf.', 'A dolphin laughed at my old one.'],
    happy: 'The dolphins are going to be so quiet.', fine: 'Nice. This one has all its corners.', unfinished: 'Half a board. I am half a surfer. Deal.',
  },
];

export interface BoardOrder { surfer: Surfer; line: string; design: SurfboardDesign; }

/** The day's order. Seeded by the day, so backing out and coming back shows the same surfer. */
export function rollBoardOrder(day: number): BoardOrder {
  let a = (day * 7919 + 1311) >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)];
  const surfer = SURFERS[day % SURFERS.length];
  const base = pick(BASE_COLORS).hex;
  return {
    surfer, line: pick(surfer.lines),
    design: { shape: pick(SHAPES).id, baseColor: base, stripeColor: pick(PAIRS[base]), decal: pick(DECALS).id, fins: pick(FINS).id },
  };
}

// ---------- stage feel (distances in world px, speeds in world px per second)

export const SAND = {
  reach: 15, // how close to the outline the block works
  perPx: 0.0215, // smoothing per px of travel, right on the outline
  calm: 270, wild: 800, // full bite up to calm; a wild scribble only skims
  wildBite: 0.3,
  ding: 0.95, // extra sanding a spot takes before it dents
};
export const PAINT = {
  brush: { rx: 7, ry: 13 }, detail: 8,
  load: 0.36, // paint laid per 3 px of travel
  calm: 300, wild: 950, wildLoad: 0.22,
  tape: 5, // masking tape width around the decal
  spillGrace: 25,
};
export const POLISH = {
  reach: 17, perPx: 0.022,
  lazy: 0.32, // shine rate when you rub in straight lines instead of circles
  turn: 5, // heading change (rad/s) that counts as a proper circle
};
/** Done at `full`; the Next button opens at `next`. */
export const STAGE = { full: 0.985, next: 0.6 };

// ---------- grading and pay

export type Grade = 'Good' | 'Great' | 'Perfect';
export interface StageScores { sand: number; paint: number; polish: number; } // 0-100
export interface OrderMatch { shape: boolean; fins: boolean; base: boolean; decal: boolean; stripe: boolean; }
export interface BoardResult { scores: StageScores; match: OrderMatch; matched: number; overall: number; grade: Grade; pay: number; tip: number; total: number; }

export const PAY = {
  floor: 40, top: 140, curve: 2.5,
  from: 40, // overall score that still only earns the floor
  great: 70, perfect: 90,
  tip: [5, 15] as const, // every detail right: from a rough board to flawless work
  /** Stopping early: what the surfer gives for a sanded blank, or a painted board without its polish. */
  unfinished: [0, 12, 28] as const,
};
const WEIGHT = { sand: 0.27, paint: 0.3, polish: 0.18, order: 0.25 };

export function gradeBoard(scores: StageScores, order: SurfboardDesign, made: SurfboardDesign): BoardResult {
  const match: OrderMatch = {
    shape: made.shape === order.shape, fins: made.fins === order.fins, base: made.baseColor === order.baseColor,
    decal: made.decal === order.decal, stripe: made.stripeColor === order.stripeColor,
  };
  const matched = Object.values(match).filter(Boolean).length;
  const craft = scores.sand * WEIGHT.sand + scores.paint * WEIGHT.paint + scores.polish * WEIGHT.polish;
  const overall = craft + (matched / 5) * 100 * WEIGHT.order;
  const f = Math.max(0, Math.min(1, (overall - PAY.from) / (100 - PAY.from)));
  const pay = Math.round(PAY.floor + (PAY.top - PAY.floor) * f ** PAY.curve);
  const k = craft / ((1 - WEIGHT.order) * 100);
  const tip = matched === 5 ? Math.round(PAY.tip[0] + (PAY.tip[1] - PAY.tip[0]) * Math.max(0, Math.min(1, (k - 0.4) / 0.6))) : 0;
  const grade: Grade = overall >= PAY.perfect && matched === 5 ? 'Perfect' : overall >= PAY.great ? 'Great' : 'Good';
  return { scores, match, matched, overall, grade, pay, tip, total: pay + tip };
}

export const shapeName = (id: string): string => SHAPES.find((s) => s.id === id)?.name ?? SHAPES[0].name;
