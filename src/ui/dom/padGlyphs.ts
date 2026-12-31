// The gamepad's buttons as 16x16 pixel art, in Xbox letters or PlayStation shapes. Painted once each, then reused.
import { PAD_BUTTONS, type PadInput } from '../../config/controlsData';
import { glyphSet, type GlyphSet } from '../padPrefs';

export const GLYPH = 16;
export const PAD_INPUTS: readonly PadInput[] = [...PAD_BUTTONS, 'L', 'R'];

/** Color letters used in the art below. A space is clear. */
const INK = '#141c2c', FACE = '#2f3d56', LIT = '#53668a', WHITE = '#fff6e4', DIM = '#8493ad', GOLD = '#ffd45e';

/** 5 rows each, 3 to 5 wide. */
const FONT: Record<string, string[]> = {
  A: ['.##.', '#..#', '####', '#..#', '#..#'], B: ['###.', '#..#', '###.', '#..#', '###.'], X: ['#..#', '#..#', '.##.', '#..#', '#..#'], Y: ['#..#', '#..#', '.##.', '.##.', '.##.'],
  L: ['#..', '#..', '#..', '#..', '###'], R: ['##.', '#.#', '##.', '#.#', '#.#'], T: ['###', '.#.', '.#.', '.#.', '.#.'], b: ['##.', '#.#', '##.', '#.#', '##.'],
  1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['##.', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.#.', '..#', '##.'],
};
/** PlayStation's four shapes, 7x7. */
const SHAPES: Record<string, string[]> = {
  A: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#'], B: ['..###..', '.#...#.', '#.....#', '#.....#', '#.....#', '.#...#.', '..###..'],
  X: ['#######', '#.....#', '#.....#', '#.....#', '#.....#', '#.....#', '#######'], Y: ['...#...', '..#.#..', '..#.#..', '.#...#.', '.#...#.', '#.....#', '#######'],
};
const LETTER: Record<GlyphSet, Record<'A' | 'B' | 'X' | 'Y', string>> = {
  xbox: { A: '#8fd66a', B: '#ff8a70', X: '#7cc4ff', Y: '#ffd45e' }, playstation: { A: '#9cc0ff', B: '#ff8f8f', X: '#f0a8dc', Y: '#7fe0c0' },
};
const WORDS: Record<GlyphSet, Partial<Record<PadInput, string>>> = {
  xbox: { LB: 'Lb', RB: 'Rb', LT: 'LT', RT: 'RT', L: 'L', R: 'R', LS: 'L', RS: 'R' }, playstation: { LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', L: 'L', R: 'R', LS: 'L', RS: 'R' },
};
/** What each button is called in words. */
const NAMES: Record<GlyphSet, Record<PadInput, string>> = {
  xbox: { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', View: 'View', Menu: 'Menu', LS: 'Left stick in', RS: 'Right stick in', Up: 'D-pad up', Down: 'D-pad down', Left: 'D-pad left', Right: 'D-pad right', L: 'Left stick', R: 'Right stick' },
  playstation: { A: 'Cross', B: 'Circle', X: 'Square', Y: 'Triangle', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', View: 'Create', Menu: 'Options', LS: 'L3', RS: 'R3', Up: 'D-pad up', Down: 'D-pad down', Left: 'D-pad left', Right: 'D-pad right', L: 'Left stick', R: 'Right stick' },
};
export const padName = (b: PadInput, set: GlyphSet = glyphSet()): string => NAMES[set][b];

/** 16 rows of 16 colors, null where it's clear. */
export function glyphArt(b: PadInput, set: GlyphSet): (string | null)[][] {
  const px: (string | null)[][] = Array.from({ length: GLYPH }, () => Array<string | null>(GLYPH).fill(null));
  const put = (x: number, y: number, c: string) => { if (px[y] && x >= 0 && x < GLYPH) px[y][x] = c; };
  const stamp = (rows: string[], x: number, y: number, c: string) => rows.forEach((r, j) => [...r].forEach((v, i) => { if (v === '#') put(x + i, y + j, c); }));
  /** A filled shape with a dark outline and a lit top edge. */
  const body = (inside: (x: number, y: number) => boolean, face = FACE) => {
    for (let y = 0; y < GLYPH; y++) for (let x = 0; x < GLYPH; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      put(x, y, edge ? INK : !inside(x, y - 2) ? LIT : face);
    }
  };
  const disc = (r: number) => (x: number, y: number) => Math.hypot(x - 7.5, y - 7.5) <= r;
  const word = (w: string, y: number, c = WHITE) => {
    const width = [...w].reduce((n, ch) => n + FONT[ch][0].length + 1, -1);
    let x = Math.round((GLYPH - width) / 2);
    for (const ch of w) { stamp(FONT[ch], x, y, c); x += FONT[ch][0].length + 1; }
  };
  if (b === 'A' || b === 'B' || b === 'X' || b === 'Y') {
    body(disc(7.95));
    if (set === 'playstation') stamp(SHAPES[b], 4, 4, LETTER[set][b]); else stamp(FONT[b], 6, 5, LETTER[set][b]);
  } else if (b === 'LB' || b === 'RB') {
    const cut = (x: number, y: number) => (b === 'LB' ? x : 15 - x) + (y - 3) >= 3;
    body((x, y) => y >= 3 && y <= 12 && x >= 0 && x <= 15 && cut(x, y));
    word(WORDS[set][b]!, 6);
  } else if (b === 'LT' || b === 'RT') {
    body((x, y) => y >= 1 && y <= 14 && x >= 1 && x <= 14 && Math.hypot(Math.max(0, 6 - y), Math.max(0, x < 7.5 ? 6 - x : x - 9)) <= 5.4);
    word(WORDS[set][b]!, 6);
  } else if (b === 'View' || b === 'Menu') {
    body((x, y) => y >= 2 && y <= 13 && x >= 0 && x <= 15 && Math.hypot(Math.max(0, 5.5 - x, x - 9.5), y - 7.5) <= 5.9);
    if (b === 'Menu') for (const y of [5, 7, 9]) for (let x = 5; x <= 10; x++) put(x, y, WHITE);
    else if (set === 'xbox') { const box = ['####', '#..#', '#..#', '####']; stamp(box, 4, 4, DIM); stamp(box, 7, 7, WHITE); } else stamp(['#..#..#', '.#.#.#.', '.......', '...#...'], 5, 5, WHITE);
  } else if (b === 'Up' || b === 'Down' || b === 'Left' || b === 'Right') {
    body((x, y) => (x >= 5 && x <= 10 && y >= 0 && y <= 15) || (y >= 5 && y <= 10 && x >= 0 && x <= 15));
    const tip = { Up: ['.##.', '####'], Down: ['####', '.##.'], Left: ['.#', '##', '##', '.#'], Right: ['#.', '##', '##', '#.'] }[b];
    const [x, y] = { Up: [6, 2], Down: [6, 12], Left: [2, 6], Right: [12, 6] }[b];
    stamp(tip, x, y, GOLD);
  } else {
    const pressed = b === 'LS' || b === 'RS';
    body(disc(7.95), pressed ? '#1e2940' : FACE);
    if (pressed) { word(WORDS[set][b]!, 3); stamp(['#####', '.###.', '..#..'], 5, 10, GOLD); } else {
      word(WORDS[set][b]!, 5);
      for (const [px0, py0] of [[7, 1], [8, 1], [7, 14], [8, 14], [1, 7], [1, 8], [14, 7], [14, 8]]) put(px0, py0, GOLD);
    }
  }
  return px;
}

/** The D-pad with all four arms lit. */
function dpadArt(set: GlyphSet): (string | null)[][] {
  const arms = (['Up', 'Down', 'Left', 'Right'] as const).map((b) => glyphArt(b, set));
  return arms[0].map((row, y) => row.map((c, x) => arms.find((a) => a[y][x] === GOLD)?.[y][x] ?? c));
}

const urls = new Map<string, string>();
type Picture = PadInput | 'Dpad';
function glyphUrl(b: Picture, set: GlyphSet): string {
  const key = `${set}-${b}`;
  let url = urls.get(key);
  if (url === undefined) {
    const c = Object.assign(document.createElement('canvas'), { width: GLYPH, height: GLYPH }), g = c.getContext('2d');
    if (g) (b === 'Dpad' ? dpadArt(set) : glyphArt(b, set)).forEach((row, y) => row.forEach((color, x) => { if (color) { g.fillStyle = color; g.fillRect(x, y, 1, 1); } }));
    urls.set(key, (url = g ? c.toDataURL() : ''));
  }
  return url;
}

/** One button's picture. It repaints when the player picks the other set. */
export const padGlyph = (b: PadInput): HTMLImageElement => picture(b);
export const dpadGlyph = (): HTMLImageElement => picture('Dpad');
function picture(b: Picture): HTMLImageElement {
  const img = Object.assign(document.createElement('img'), { className: 'pad-glyph', draggable: false });
  img.dataset.pad = b;
  dress(img);
  return img;
}
function dress(img: HTMLImageElement): void {
  const b = img.dataset.pad as Picture;
  img.src = glyphUrl(b, glyphSet()); img.alt = b === 'Dpad' ? 'D-pad' : padName(b);
}
/** After the player picks the other set. */
export function redressGlyphs(): void { document.querySelectorAll<HTMLImageElement>('img.pad-glyph').forEach(dress); }
