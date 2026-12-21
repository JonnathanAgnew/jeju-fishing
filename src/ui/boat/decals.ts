// Hull decals for upgraded boats (levels 3-6 since v0.4), 3 per boat, in the order of DECALS in
// config/boatCosmeticsData.ts. Each draws into a scratch grid in one paint color ('#'), its
// cool shadow ('+') and warm highlight ('o'); the caller outlines it and clips it to the hull side.
import { INK, PixelGrid } from './pixelGrid';
import type { Shades } from './shade';

/** The paintable strip of hull side: columns x0..x1, rows yTop..yBot, and where emblems sit. */
export interface DecalArea { x0: number; x1: number; yTop: number; yBot: number; cx: number; }

type Draw = (g: PixelGrid, a: DecalArea, c: Shades) => void;
const pal = (c: Shades) => ({ '#': c.base, '+': c.lo, o: c.hi, k: INK });

function stampCentered(g: PixelGrid, cx: number, a: DecalArea, rows: string[], c: Shades): void {
  const w = Math.max(...rows.map((r) => r.length));
  const y = Math.round((a.yTop + a.yBot) / 2 - rows.length / 2 + 0.5);
  g.stamp(Math.round(cx - w / 2), y, rows, pal(c));
}

// ---- Fishing Dinghy ----
const waveStripes: Draw = (g, a, c) => {
  const mid = Math.round((a.yTop + a.yBot) / 2);
  for (let x = a.x0 + 2; x <= a.x1 - 3; x++) {
    const y = mid - 1 + Math.round(Math.sin(x * 0.42) * 1.4);
    g.set(x, y, c.hi); g.set(x, y + 1, c.base);
    g.set(x, y + 3, c.base); g.set(x, y + 4, c.lo);
  }
};

const sharkTeeth: Draw = (g, a, c) => {
  const len = 17, x0 = a.x1 - len - 9;
  const top = a.yTop, bot = a.yBot;
  for (let i = 0; i < len; i++) {
    const x = x0 + i;
    const pinch = Math.max(0, Math.floor((i - (len - 6)) / 2)); // the grin narrows toward the bow
    const back = i === 0 ? 1 : 0; // round the back corner
    const t = top + pinch + back, b = bot - pinch - back;
    if (b - t < 2) { g.set(x, Math.round((t + b) / 2), c.base); continue; }
    g.set(x, t, c.base); g.set(x, b, c.lo); // lips
    for (let y = t + 1; y < b; y++) g.set(x, y, INK);
    // Upper teeth hang down; lower teeth point up, offset half a tooth.
    if (i % 3 !== 0) g.set(x, t + 1, c.hi);
    if (i % 3 === 1 && b - t > 3) g.set(x, t + 2, c.hi);
    if ((i + 1) % 3 !== 0) g.set(x, b - 1, c.base);
    if ((i + 1) % 3 === 1 && b - t > 4) g.set(x, b - 2, c.base);
  }
  // Eye
  g.stamp(x0 - 7, top - 1, ['.##.', '#ok#', '#kk#', '.##.'], pal(c));
};

const luckyMackerel: Draw = (g, a, c) => {
  stampCentered(g, a.cx, a, [
    '#.......+#+#+.....',
    '##...+#+#+#+#+#...',
    '.#####+#+#+#+##k#.',
    '##...oooooooooo##o',
    '#.......oooooo....',
  ], c);
};

// ---- Jeju Skiff ----
const tangerineCrest: Draw = (g, a, c) => {
  const rows = [
    '.....#+..',
    '..+####+.',
    '.+#oo###+',
    '+#oo#####',
    '+#o######',
    '.+######+',
    '..++++++.',
  ];
  stampCentered(g, a.cx, a, rows, c);
  const mid = Math.round((a.yTop + a.yBot) / 2);
  for (let i = 0; i < 9; i++) {
    g.set(a.cx - 7 - i, mid - 1, c.base); g.set(a.cx + 7 + i, mid - 1, c.base);
    if (i < 6) { g.set(a.cx - 7 - i, mid + 1, c.lo); g.set(a.cx + 7 + i, mid + 1, c.lo); }
  }
};

const racingFlame: Draw = (g, a, c) => {
  const bow = a.x1 - 2, len = Math.min(44, a.x1 - a.x0 - 6);
  const mid = (a.yTop + a.yBot) / 2;
  const half = (a.yBot - a.yTop) / 2;
  for (let x = bow; x > bow - len; x--) {
    const d = bow - x, p = d / len;
    const ph = (d % 9) / 9;
    const tongue = 1 - Math.abs(ph * 2 - 1);
    const hh = half * (1 - p * 0.9) * (0.35 + 0.65 * tongue) + 0.4;
    const yc = mid + Math.sin(d * 0.35) * 0.8 * p;
    for (let y = Math.round(yc - hh); y <= Math.round(yc + hh); y++) {
      const inner = Math.abs(y - yc) < hh * 0.45;
      g.set(x, y, inner ? c.hi : y > yc ? c.lo : c.base);
    }
  }
};

const dolHareubang: Draw = (g, a, c) => {
  stampCentered(g, a.cx, a, [
    '...###...',
    '..##o##..',
    '.#######.',
    '..#k#k#..',
    '..##+##..',
    '..#+++#..',
    '.+##k##+.',
    '.+#+#+#+.',
  ], c);
};

// ---- Haenyeo Trawler ----
const haenyeoDiver: Draw = (g, a, c) => {
  // A haenyeo mid duck-dive: fins kicking up out of a wave line, her tewak float bobbing beside her.
  stampCentered(g, a.cx, a, [
    '##...##.............',
    '#o#.#o#.............',
    '.##.##.......###....',
    '..###.......#o+o#...',
    '..#+#.......#+o+#...',
    '#+###+#+#+#+#+#+#+#+',
    '.+...+...+...+...+..',
  ], c);
};

const anchorRope: Draw = (g, a, c) => {
  const rows = [
    '...#o#...',
    '...#.#...',
    '...###...',
    '.###o###.',
    '....#....',
    '....#....',
    '#...#...#',
    '##..#..##',
    '.#######.',
  ];
  stampCentered(g, a.cx, a, rows, c);
  const top = Math.round((a.yTop + a.yBot) / 2 - rows.length / 2 + 0.5);
  // Twisted rope swooping back from the ring.
  for (let x = a.cx - 2; x > a.cx - 30 && x > a.x0 + 1; x--) {
    const d = a.cx - 2 - x;
    const y = top + 1 + Math.round(Math.sin(d * 0.22) * 2 + d * 0.05);
    g.set(x, y, d % 2 ? c.base : c.hi);
    g.set(x, y + 1, d % 2 ? c.lo : c.base);
  }
};

const harborCrest: Draw = (g, a, c) => {
  stampCentered(g, a.cx, a, [
    '###########',
    '#....o....#',
    '#...###...#',
    '#....#....#',
    '#...#+#...#',
    '#+#+###+#+#',
    '.#.+#+#+.#.',
    '..#.....#..',
    '...#####...',
  ], c);
  const mid = Math.round((a.yTop + a.yBot) / 2) - 3;
  for (let i = 0; i < 4; i++) { g.set(a.cx - 8 - i * 2, mid, c.lo); g.set(a.cx + 8 + i * 2, mid, c.lo); }
};

// ---- Island Cruiser ----
const hallasanPeak: Draw = (g, a, c) => {
  const base = a.yBot - 1, peak = 8;
  for (let dx = -14; dx <= 14; dx++) {
    const hgt = Math.min(peak, Math.round(peak + 1 - Math.abs(dx) * 0.62));
    for (let k = 0; k < hgt; k++) {
      const y = base - k;
      const crater = k === hgt - 1 && Math.abs(dx) <= 1 && hgt === peak;
      if (crater) continue;
      const snow = k >= hgt - 2 && hgt >= peak - 2;
      g.set(a.cx + dx, y, snow ? c.hi : dx < -2 && k < hgt - 1 ? c.lo : c.base);
    }
  }
  // Wind lines drifting past the summit.
  g.hline(a.cx + 9, a.cx + 15, base - 7, c.base);
  g.hline(a.cx - 17, a.cx - 11, base - 5, c.base);
};

const goldenTuna: Draw = (g, a, c) => {
  stampCentered(g, a.cx, a, [
    '...........#..........',
    '##.......+###.........',
    '.##..+++########+.....',
    '..##+##############k#.',
    '..###oooooooooooooo###',
    '.##..+.+.+oooooooo##..',
    '##.........##.........',
  ], c);
};

const compassRose: Draw = (g, a, c) => {
  const cy = Math.round((a.yTop + a.yBot) / 2), cx = a.cx;
  const r = Math.min(5, Math.floor((a.yBot - a.yTop) / 2));
  for (let d = -r; d <= r; d++) {
    g.set(cx + d, cy, c.base); g.set(cx, cy + d, c.base);
    if (Math.abs(d) <= r - 3) { g.set(cx + d, cy - 1, c.hi); g.set(cx + d, cy + 1, c.lo); g.set(cx - 1, cy + d, c.hi); g.set(cx + 1, cy + d, c.lo); }
  }
  for (let d = 1; d <= r - 2; d++) {
    g.set(cx + d, cy - d, c.lo); g.set(cx - d, cy - d, c.lo); g.set(cx + d, cy + d, c.lo); g.set(cx - d, cy + d, c.lo);
  }
  g.set(cx, cy, c.hi);
  // Ring
  for (let t = 0; t < 32; t++) {
    const ang = (t / 32) * Math.PI * 2;
    if (t % 2) g.set(cx + Math.round(Math.cos(ang) * (r - 1)), cy + Math.round(Math.sin(ang) * (r - 1)), c.base);
  }
  // Bearing ticks running aft.
  for (let i = 1; i <= 5; i++) g.set(cx - r - 2 - i * 3, cy, c.lo);
};

/** Decal painters by boat level, index-aligned with DECALS. `outline` = wrap in ink. */
export const DECAL_ART: Record<number, { draw: Draw; outline: boolean }[]> = {
  3: [{ draw: waveStripes, outline: false }, { draw: sharkTeeth, outline: true }, { draw: luckyMackerel, outline: true }],
  4: [{ draw: tangerineCrest, outline: true }, { draw: racingFlame, outline: true }, { draw: dolHareubang, outline: true }],
  5: [{ draw: haenyeoDiver, outline: true }, { draw: anchorRope, outline: true }, { draw: harborCrest, outline: true }],
  6: [{ draw: hallasanPeak, outline: true }, { draw: goldenTuna, outline: true }, { draw: compassRose, outline: true }],
};
