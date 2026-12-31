// Surfboard Shop (freeform studio since v0.8 Pass 2): board parts, paints, brushes, patterns, the surfers
// and their wishes, and pay. The pay is flat: nothing about the painting is ever judged.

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
/** Every paint on the shelf. */
export const PAINTS: PaintColor[] = [
  ...BASE_COLORS, ...STRIPE_COLORS,
  { hex: '#2a2a34', name: 'Basalt' },
  { hex: '#8d95a0', name: 'Sea mist' },
  { hex: '#4f9a55', name: 'Tea green' },
  { hex: '#6fb8ec', name: 'Clear sky' },
  { hex: '#9a78cf', name: 'Lavender' },
  { hex: '#8a5636', name: 'Driftwood' },
];

// ---------- tools

export type BrushId = 'small' | 'medium' | 'large' | 'spray';
/** r: radius on the big board in world px. */
export const BRUSHES: { id: BrushId; name: string; r: number }[] = [
  { id: 'small', name: 'Small', r: 1.6 },
  { id: 'medium', name: 'Medium', r: 4 },
  { id: 'large', name: 'Large', r: 9 },
  { id: 'spray', name: 'Spray', r: 12 },
];
/** Specks per second while the can is held down, and how much paint one speck adds to its pixel. */
export const SPRAY = { rate: 950, load: 0.45 };
/** The brush moved by keys or the left stick, in world px per second. `ease` above 1 makes a small push of the stick finer. */
export const HAND = { keys: 120, stick: 190, ease: 1.6 };
/** How much of the chosen opacity the lightest pull of the trigger lays down. */
export const LIGHT_PULL = 0.25;
export const OPACITIES = [25, 50, 75, 100] as const;
export const UNDO_STEPS = 24;

/** Patterns cover the whole board in one press; stamps are placed by hand. */
export type PatternId = 'fill' | 'fade' | 'stripe' | 'sunset' | 'waves' | 'dots' | 'checker' | 'flames';
export const PATTERNS: { id: PatternId; name: string }[] = [
  { id: 'fill', name: 'Full coat' },
  { id: 'fade', name: 'Nose fade' },
  { id: 'stripe', name: 'Racing stripe' },
  { id: 'sunset', name: 'Sunset' },
  { id: 'waves', name: 'Waves' },
  { id: 'dots', name: 'Dots' },
  { id: 'checker', name: 'Checker' },
  { id: 'flames', name: 'Flames' },
];
export type StampId = 'flower' | 'star' | 'sun' | 'fish';
export const STAMPS: { id: StampId; name: string }[] = [
  { id: 'flower', name: 'Flower' },
  { id: 'star', name: 'Star' },
  { id: 'sun', name: 'Sun' },
  { id: 'fish', name: 'Fish' },
];

// ---------- surfers and their wishes

export type SurferLook = 'bora' | 'dol' | 'jun';
export interface Surfer { id: SurferLook; name: string; lines: string[]; happy: string; fine: string; }
export const SURFERS: Surfer[] = [
  {
    id: 'bora', name: 'Bo-ra',
    lines: ['My last board is somewhere near Busan now.', 'Swell is up at Jungmun. I told my boss I have the flu.'],
    happy: 'I am never telling anyone where I got this.', fine: 'She floats, she turns, she is mine.',
  },
  {
    id: 'dol', name: 'Uncle Dol',
    lines: ['Sixty-eight years old. Only fell off twice today.', 'The doctor said take it easy. So, a board.'],
    happy: 'Beautiful. My wife will want one too.', fine: 'Good solid board. Like me.',
  },
  {
    id: 'jun', name: 'Jun',
    lines: ['Need a board that makes me look like I can surf.', 'A dolphin laughed at my old one.'],
    happy: 'The dolphins are going to be so quiet.', fine: 'Nice. This one has all its corners.',
  },
];

/** What the surfer would love. A hint for a small tip, never a test. */
export interface BoardWish { surfer: Surfer; line: string; shape: ShapeId; fins: FinId; color: PaintColor; }

/** The day's wish. Seeded by the day, so backing out and coming back shows the same surfer. */
export function rollBoardWish(day: number): BoardWish {
  let a = (day * 7919 + 1311) >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)];
  const surfer = SURFERS[day % SURFERS.length];
  return { surfer, line: pick(surfer.lines), shape: pick(SHAPES).id, fins: pick(FINS).id, color: pick(BASE_COLORS) };
}

// ---------- pay

/** Every board sells for `board`. `build`: shape and fins as wished. `color`: the wished color is on it somewhere. */
export const PAY = { board: 70, build: 5, color: 5 };
/** Pixels of the wished color that count as "somewhere" on the big board (about two dabs of the small brush). */
export const COLOR_SEEN = 12;

export interface BoardSale { build: number; color: number; total: number; }
export function sellBoard(wish: BoardWish, shape: ShapeId, fins: FinId, colorUsed: boolean): BoardSale {
  const build = shape === wish.shape && fins === wish.fins ? PAY.build : 0, color = colorUsed ? PAY.color : 0;
  return { build, color, total: PAY.board + build + color };
}

export const shapeName = (id: string): string => SHAPES.find((s) => s.id === id)?.name ?? SHAPES[0].name;
