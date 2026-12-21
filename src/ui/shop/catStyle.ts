// Restyles the harbor tom's pixel sprites for the Cat Customizer (v0.5 Pass 2).
//
// The sprites in harborArt.ts are rows of palette letters: o outline, b body, d stripe, l light
// belly/muzzle, p pink (ears, nose), e eye, k pupil, w white paws. styleCat() takes one of those
// sprites and a CatCosmetics look and returns new rows plus a palette:
//   1. breed traits: ear shape (pointed / folded / tufted / big / small / round), tail plume, face marks
//   2. fur pattern on the body (P = pattern color, Q = calico's third color)
//   3. size: Small drops a column and a row, Fluffy / Chonk widen (and Chonk gets taller)
//   4. fluff fringe outside the outline (F) for long-haired breeds and plush sizes
// Results are cached per sprite + look, so drawing every frame stays cheap.
import Phaser from 'phaser';
import {
  BREEDS, COAT_COLORS, PATTERNS, PATTERN_COLORS, SIZES, type CatCosmetics, type PatternId,
} from '../../config/catCosmeticsData';

/** Which sprite is being styled: it decides which rows are ears, face, tail and legs. */
export type CatPart = 'sit' | 'sleep' | 'walk' | 'head';

export interface StyledCat { rows: string[]; pal: Record<string, number>; dx: number; dy: number; }

interface PartInfo {
  ears: number; // rows from the top that hold ears (0 = none)
  face: [number, number]; // row range of the face (inclusive)
  faceCols: [number, number]; // column range of the face
  tailCols: [number, number]; // column range of the tail (-1 = none)
  tailRows: [number, number];
  widenCol: number; // column duplicated to widen
  tallRow: number; // row duplicated to make taller (-1 = never)
  legRows: number; // rows from the bottom that are legs/paws
}

const PARTS: Record<CatPart, PartInfo> = {
  sit: { ears: 2, face: [2, 6], faceCols: [0, 9], tailCols: [9, 11], tailRows: [7, 13], widenCol: 5, tallRow: 9, legRows: 1 },
  sleep: { ears: 2, face: [2, 6], faceCols: [9, 17], tailCols: [0, 4], tailRows: [3, 7], widenCol: 6, tallRow: 4, legRows: 0 },
  walk: { ears: 0, face: [0, -1], faceCols: [0, -1], tailCols: [0, 3], tailRows: [0, 4], widenCol: 7, tallRow: 6, legRows: 2 },
  head: { ears: 2, face: [2, 5], faceCols: [0, 7], tailCols: [-1, -1], tailRows: [-1, -1], widenCol: 4, tallRow: -1, legRows: 0 },
};

const mix = (a: number, b: number, t: number) => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const light = (c: number, t: number) => mix(c, 0xffffff, t);
const dark = (c: number, t: number) => mix(c, 0x0c0810, t);
const hash = (x: number, y: number, s = 0) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Palette for a look. */
export function catPalette(look: CatCosmetics): Record<string, number> {
  const breed = BREEDS[look.breed];
  let coat = COAT_COLORS[look.coat].color;
  if (breed.hairless) coat = mix(coat, 0xe6b4a4, 0.55); // warm skin
  const pat = PATTERN_COLORS[look.patternColor].color;
  const isDark = ((coat >> 16) & 255) + ((coat >> 8) & 255) + (coat & 255) < 200;
  return {
    o: isDark ? 0x0a0810 : dark(coat, 0.78),
    b: coat,
    d: dark(coat, 0.28),
    l: isDark ? light(coat, 0.28) : light(coat, 0.5),
    p: 0xf29aa0,
    e: breed.eye,
    k: 0x1a1a22,
    w: isDark ? light(coat, 0.75) : light(coat, 0.72),
    P: pat,
    Q: PATTERN_COLORS[look.patternColor].name === 'Charcoal' || PATTERN_COLORS[look.patternColor].name === 'Midnight' ? 0xd8782a : 0x2e2a36,
    F: breed.hairless ? coat : light(coat, 0.18),
    G: dark(coat, 0.12), // fringe shade
  };
}

const cache = new Map<string, StyledCat>();
const lookKey = (l: CatCosmetics) => `${l.breed}.${l.size}.${l.coat}.${l.pattern}.${l.patternColor}`;

export function styleCat(rows: string[], part: CatPart, look: CatCosmetics): StyledCat {
  const key = `${part}|${lookKey(look)}|${rows.join('/')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size > 600) cache.clear();
  const info = PARTS[part];
  const breed = BREEDS[look.breed];
  const size = SIZES[look.size];
  const pattern = PATTERNS[look.pattern].id as PatternId;
  let g = rows.map((r) => r.split(''));
  const H0 = g.length, W0 = g[0].length;
  let tallInserted = 0;

  // ---- 1. breed: ears ----
  const tips = (row: string[]) => row.map((c, i) => (c === 'o' ? i : -1)).filter((i) => i >= 0);
  if (info.ears) {
    const r0 = g[0], r1 = g[1];
    const earTips = tips(r0);
    switch (breed.ears) {
      case 'folded':
        g[0] = r0.map(() => '.');
        g[1] = r1.map((c, i) => (c === 'p' ? 'o' : c === 'o' && earTips.some((t) => Math.abs(t - i) <= 1) ? 'o' : c));
        break;
      case 'small':
        g[0] = r0.map(() => '.');
        break;
      case 'round':
        g[0] = r0.map(() => '.');
        g[1] = r1.map((c) => (c === 'p' ? 'b' : c));
        break;
      case 'big': {
        // Taller ears: a new tip row above, and the old tip row becomes a pink-lined ear.
        const top = r0.map(() => '.');
        earTips.forEach((t) => { top[t] = 'o'; });
        g[0] = r0.map((c, i) => (earTips.includes(i) ? 'p' : c));
        earTips.forEach((t) => { if (g[0][t - 1] === '.') g[0][t - 1] = 'o'; if (g[0][t + 1] === '.') g[0][t + 1] = 'o'; });
        g.unshift(top);
        break;
      }
      case 'tufted': {
        const top = r0.map(() => '.');
        earTips.forEach((t) => { top[t] = 'o'; if (t + 1 < top.length) top[t + 1] = 'o'; });
        g.unshift(top);
        break;
      }
      default: break;
    }
  }
  const earShift = g.length - H0; // rows added on top by the ears
  const R = (r: number) => r + earShift;

  // ---- 1b. breed: tail + face ----
  if (info.tailCols[0] >= 0) {
    const [c0, c1] = info.tailCols, [t0, t1] = info.tailRows;
    if (breed.tail === 'plume') {
      for (let y = R(t0); y <= Math.min(g.length - 1, R(t1)); y++) {
        for (let x = c0; x <= c1; x++) {
          if (g[y][x] === '.' && ((g[y][x - 1] ?? '.') === 'o' || (g[y][x + 1] ?? '.') === 'o') && hash(x, y, 3) < 0.6) g[y][x] = 'o';
        }
      }
    }
  }
  if (info.face[1] >= info.face[0]) {
    const [f0, f1] = info.face;
    if (breed.face === 'wrinkle' && g[R(f0) + 1]) {
      const row = g[R(f0) + 1];
      row.forEach((c, i) => { if (c === 'b' && i % 2 === 0 && i >= info.faceCols[0] && i <= info.faceCols[1]) row[i] = 'd'; });
    }
    if (breed.face === 'round' || breed.face === 'flat') {
      // Puffed cheeks: light fur at the sides of the muzzle row.
      const row = g[Math.min(R(f1) - 1, g.length - 1)];
      const firstB = row.indexOf('b'), lastB = row.lastIndexOf('b');
      if (firstB >= 0) { row[firstB] = 'l'; row[lastB] = 'l'; }
    }
    if (breed.face === 'flat') {
      // Pushed-in nose: the pink nose pixel turns dark.
      for (let y = R(f0); y <= Math.min(R(f1), g.length - 1); y++) g[y] = g[y].map((c) => (c === 'p' && y > R(f0) + 1 ? 'k' : c));
    }
  }

  // ---- 2. pattern ----
  const H = g.length, W = g[0].length;
  const inFace = (x: number, y: number) => y >= R(info.face[0]) && y <= R(info.face[1]) && x >= info.faceCols[0] && x <= info.faceCols[1];
  const inTail = (x: number, y: number) => info.tailCols[0] >= 0 && x >= info.tailCols[0] && x <= info.tailCols[1] && y >= R(info.tailRows[0]) && y <= R(info.tailRows[1]);
  const inEars = (_x: number, y: number) => info.ears > 0 && y < info.ears + earShift + 1;
  const inLegs = (_x: number, y: number) => info.legRows > 0 && y >= H - info.legRows;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = g[y][x];
      if (c !== 'b' && c !== 'd' && c !== 'l' && c !== 'w') continue;
      let out = c === 'd' ? 'b' : c;
      switch (pattern) {
        case 'stripes': if (c === 'd') out = 'P'; break;
        case 'bib': if (c === 'l' || c === 'w' || (c === 'b' && !inFace(x, y) && !inTail(x, y) && Math.abs(x - W / 2) < W * 0.18 && y > H * 0.45)) out = 'P'; break;
        case 'patches': {
          if (c === 'b' || c === 'd') {
            const n = hash(Math.floor(x / 3), Math.floor(y / 3), 9);
            if (n > 0.62) out = 'P'; else if (n < 0.2) out = 'Q';
          }
          break;
        }
        case 'spots': if ((c === 'b' || c === 'd') && !inEars(x, y) && hash(x, y, 5) < 0.16) out = 'P'; break;
        case 'point': if ((c === 'b' || c === 'd' || c === 'w') && (inEars(x, y) || inTail(x, y) || inLegs(x, y) || (inFace(x, y) && c !== 'w' && Math.abs(x - (info.faceCols[0] + info.faceCols[1]) / 2) < 2.5))) out = 'P'; break;
        default: break;
      }
      g[y][x] = out;
    }
  }

  // ---- 3. size ----
  const dupCol = (col: number, n: number) => { g = g.map((r) => [...r.slice(0, col), ...Array(n).fill(0).map(() => r[col]), ...r.slice(col)]); };
  const dropCol = (col: number) => { g = g.map((r) => [...r.slice(0, col), ...r.slice(col + 1)]); };
  const widen = part === 'head' ? Math.round(size.widen / 2) : size.widen;
  if (widen > 0) dupCol(info.widenCol, widen);
  else if (size.shrink && part !== 'head') dropCol(info.widenCol);
  if (info.tallRow >= 0) {
    const tr = R(info.tallRow);
    if (size.tall > 0) { g.splice(tr, 0, [...g[tr]]); tallInserted = 1; }
    else if (size.shrink && g.length > 6) { g.splice(tr, 1); tallInserted = -1; }
  }

  // ---- 4. fluff fringe ----
  const fluff = breed.hairless ? 0 : Math.min(2, breed.fluff + size.fluff);
  if (fluff > 0) {
    const w = g[0].length;
    g = [Array(w + 2).fill('.'), ...g.map((r) => ['.', ...r, '.'])];
    const src = g.map((r) => [...r]);
    for (let y = 0; y < g.length; y++) {
      for (let x = 0; x < g[0].length; x++) {
        if (src[y][x] !== '.') continue;
        const nOut = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => src[y + dy]?.[x + dx] === 'o');
        if (!nOut) continue;
        if (y >= g.length - 1) continue; // never under the feet
        if (hash(x, y, 11) < (fluff === 2 ? 0.55 : 0.3)) g[y][x] = hash(x, y, 12) < 0.5 ? 'F' : 'G';
      }
    }
  }

  const out: StyledCat = {
    rows: g.map((r) => r.join('')),
    pal: catPalette(look),
    dx: -Math.round((g[0].length - W0) / 2),
    dy: -(g.length - H0),
  };
  void tallInserted;
  cache.set(key, out);
  return out;
}

/** Draw a styled cat sprite, anchored like the original (bottom-centre stays put). */
export function drawCat(g: Phaser.GameObjects.Graphics, rows: string[], part: CatPart, look: CatCosmetics, x: number, y: number, flip = false, alpha = 1): StyledCat {
  const s = styleCat(rows, part, look);
  const w = s.rows[0].length;
  s.rows.forEach((row, ry) => {
    for (let rx = 0; rx < w; rx++) {
      const c = s.pal[row[rx]];
      if (c === undefined) continue;
      g.fillStyle(c, alpha).fillRect(x + s.dx + (flip ? w - 1 - rx : rx), y + s.dy + ry, 1, 1);
    }
  });
  return s;
}
