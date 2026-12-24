// The far edge of the beach: a morning sky over a row of pastel Art Deco hotels and shops, painted into
// one strip. Stepped parapets, racing stripes, window eyebrows, neon fins and striped awnings.
import { BEACH } from '../../config/detectorData';
import { bayer, lerpRGB, rgb } from '../art';
import { hash, Px } from '../hallabong/px';
import { PASTEL, soft } from './propArt';

// A 3x5 sign alphabet, one octal digit per row.
const SIGN: Record<string, string> = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644',
  Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247', '&': '25253', "'": '22000', ' ': '00000', '-': '00700',
};
const signWidth = (s: string) => s.length * 4 - 1;
function sign(p: Px, x: number, y: number, s: string, c: number): void {
  [...s].forEach((ch, i) => [...(SIGN[ch] ?? SIGN[' '])].forEach((bits, r) => { for (let b = 0; b < 3; b++) if (Number(bits) & (4 >> b)) p.set(x + i * 4 + b, y + r, c); }));
}

type Top = 'step' | 'curve' | 'fin' | 'flat';
interface Front { w: number; h: number; wall: number; trim: number; top: Top; name: string; round?: boolean; }
const { pink, aqua, lemon, lilac, mint, coral, cream } = PASTEL;
const ROW: Front[] = [
  { w: 104, h: 96, wall: mint, trim: coral, top: 'curve', name: 'KEY LIME & CO' },
  { w: 112, h: 118, wall: pink, trim: aqua, top: 'step', name: 'HOTEL CONCHA' },
  { w: 84, h: 82, wall: cream, trim: coral, top: 'flat', name: 'CORTADITO', round: true },
  { w: 112, h: 112, wall: aqua, trim: lemon, top: 'fin', name: 'THE PELICAN' },
  { w: 96, h: 90, wall: lemon, trim: pink, top: 'curve', name: 'DECO DONUTS', round: true },
  { w: 114, h: 122, wall: lilac, trim: cream, top: 'step', name: 'FLAMINGO HOTEL' },
  { w: 88, h: 84, wall: coral, trim: mint, top: 'flat', name: 'SUDS & SALT' },
  { w: 110, h: 108, wall: cream, trim: aqua, top: 'fin', name: 'THE SEABREEZE' },
  { w: 100, h: 92, wall: pink, trim: lemon, top: 'curve', name: 'FLAN CLUB', round: true },
  { w: 116, h: 116, wall: mint, trim: pink, top: 'step', name: 'PALM COURT' },
  { w: 86, h: 84, wall: lemon, trim: lilac, top: 'flat', name: 'SANDAL BAR' },
  { w: 114, h: 110, wall: aqua, trim: coral, top: 'fin', name: 'HOTEL MAREA' },
  { w: 98, h: 94, wall: lilac, trim: lemon, top: 'curve', name: 'GELATO SOL', round: true },
  { w: 104, h: 114, wall: coral, trim: cream, top: 'step', name: 'THE CARLOTTA' },
];
const INK = 0x3a3560;

function front(p: Px, x0: number, f: Front, seed: number): void {
  const base = BEACH.street, w = f.w - 6, wall = soft(f.wall), trim = soft(f.trim), roof = base - f.h, mid = x0 + w / 2;
  const box = (x: number, y: number, ww: number, h: number, c: number) => p.rect(Math.round(x), Math.round(y), Math.round(ww), Math.round(h), c);
  // The parapet's outline: how high the wall reaches in each column.
  const lift = (x: number): number => {
    const d = Math.abs(x + 0.5 - mid) / (w / 2);
    if (f.top === 'step') return d < 0.2 ? 13 : d < 0.42 ? 8 : d < 0.62 ? 4 : 0;
    if (f.top === 'curve') return d < 0.5 ? Math.round(9 * Math.sqrt(1 - (d / 0.5) ** 2)) + 1 : 0;
    return f.top === 'fin' ? 2 : d < 0.7 ? 3 : 0;
  };
  for (let x = Math.round(x0); x < x0 + w; x++) {
    const up = lift(x), top = roof - up, side = x < x0 + 3 ? 3 : x > x0 + w - 6 ? 1 : 2;
    for (let y = top; y < base; y++) p.set(x, y, y < top + 2 ? trim[3] : y === top + 2 ? trim[1] : side === 2 && y > base - 44 && bayer(x, y) < (y - base + 44) / 150 ? wall[1] : wall[side]);
    p.set(x, top - 1, INK);
  }
  for (let y = roof; y < base; y++) { p.set(x0 - 1, y, INK); p.set(x0 + w, y, INK); for (let k = 1; k < 5; k++) p.set(x0 + w + k, y, 0x7a6a92, 0.8); }
  for (const y of [roof + 7, roof + 10, roof + 13]) box(x0 + 2, y, w - 4, 1, trim[2]); // racing stripes
  if (f.top === 'step') for (const dx of [-8, -4, 0, 4, 8]) box(mid + dx - 1, roof - 9, 2, 14, dx ? trim[2] : trim[3]);
  if (f.top === 'curve') for (let r = 5; r > 0; r -= 2) p.ellipse(mid, roof - 1, r, r, r === 3 ? wall[3] : trim[r > 3 ? 1 : 2]);

  // Upstairs windows under their eyebrows.
  const shop = base - 40, floors = Math.max(1, Math.floor((shop - roof - 18) / 22)), n = Math.floor((w - 14) / 20), gap = (w - 14 - n * 12) / Math.max(1, n - 1);
  for (let r = 0; r < floors; r++) {
    const y = roof + 21 + r * 22;
    box(x0 + 4, y - 4, w - 8, 2, trim[2]); box(x0 + 4, y - 4, w - 8, 1, trim[3]); box(x0 + 5, y - 2, w - 10, 2, wall[1]);
    for (let i = 0; i < n; i++) {
      const x = Math.round(x0 + 7 + i * (12 + gap));
      if (f.top === 'fin' && Math.abs(x + 6 - mid) < 13) continue;
      if (f.round) { p.ellipse(x + 6, y + 5, 6, 6, 0xfff6e2); p.ellipse(x + 6, y + 5, 4.4, 4.4, 0x3f86a6); p.ellipse(x + 5, y + 4, 2.4, 2, 0x9adbe4); continue; }
      box(x, y, 12, 13, 0xfff6e2); box(x + 1, y + 1, 10, 11, 0x3f86a6);
      for (let k = 0; k < 6; k++) { p.set(x + 2 + k, y + 8 - k, 0x9adbe4); p.set(x + 3 + k, y + 8 - k, 0x9adbe4); }
      if (hash(i + r * 9, seed) > 0.62) box(x + 1, y + 1, 10, 4, trim[3]); // blinds half down
      box(x + 6, y + 1, 1, 11, 0xfff6e2); box(x - 1, y + 13, 14, 1, wall[0]);
    }
  }
  if (f.top === 'fin') { // a neon fin with the building's initial letters stacked down it
    box(mid - 7, roof - 14, 14, 64, INK); box(mid - 6, roof - 13, 12, 62, trim[2]); box(mid - 6, roof - 13, 2, 62, trim[3]); box(mid + 4, roof - 13, 2, 62, trim[1]);
    [...'HOTEL'].forEach((c, i) => sign(p, Math.round(mid) - 1, roof - 5 + i * 10, c, 0xe8447a));
  }

  // The shop: glass, a door, a scalloped awning and the name over it.
  box(x0 + 5, base - 24, w - 10, 24, 0xfff6e2); box(x0 + 6, base - 23, w - 12, 19, 0x3a6f8c);
  for (let x = Math.round(x0 + 8); x < x0 + w - 9; x++) for (let y = base - 15; y < base - 4; y++) if (hash(Math.floor(x / 3), Math.floor(y / 4) + seed) > 0.66) p.set(x, y, [0xffc87a, 0xff8f9c, 0x8fe0d0, 0xfff0b0][Math.floor(hash(Math.floor(x / 3), seed) * 4)], 0.8);
  const door = Math.round(seed % 2 ? x0 + w * 0.3 : x0 + w * 0.62);
  box(door - 1, base - 23, 15, 23, 0xfff6e2); box(door, base - 22, 13, 22, trim[1]); box(door + 2, base - 20, 9, 13, 0x9adbe4); box(door + 2, base - 20, 3, 13, 0xd8f6f4); box(door + 11, base - 9, 1, 3, 0xffe07a);
  box(x0 + 5, base - 4, door - x0 - 6, 4, trim[2]); box(door + 14, base - 4, x0 + w - 19 - door, 4, trim[2]);
  const stripe = soft(f.trim === cream ? f.wall : f.trim);
  for (let y = 0; y < 10; y++) for (let x = Math.round(x0 + 2 - y * 0.3); x < x0 + w - 2 + y * 0.3; x++) {
    const s = Math.floor((x - x0 + 60) / 6);
    if (y > 7 && (x - x0 + 60) % 6 === (y === 8 ? 0 : (x - x0 + 60) % 6)) if (y === 9 || (x - x0 + 60) % 6 === 0) continue;
    p.set(x, base - 32 + y, s % 2 ? (y < 2 ? 0xffffff : y > 6 ? 0xe8d8cc : 0xfff6ec) : stripe[y < 2 ? 3 : y > 6 ? 1 : 2]);
  }
  p.rect(Math.round(x0 + 6), base - 22, w - 12, 2, 0x1f3f5c, 0.45); // its shade on the glass
  const sw = signWidth(f.name), sx = Math.round(mid - sw / 2);
  box(sx - 4, base - 43, sw + 8, 10, INK); box(sx - 3, base - 42, sw + 6, 8, 0xfffaf0);
  sign(p, sx, base - 41 + 1, f.name, soft(f.wall === cream || f.wall === lemon ? 0xd8507a : f.wall)[0]);
  box(x0, base - 1, w, 1, 0x8c7c98);
}

const mixed = (stops: number[], t: number, x: number, y: number) => { const k = Math.min(stops.length - 2, Math.floor(t * (stops.length - 1))), f = Math.floor((t * (stops.length - 1) - k) * 5 + bayer(x, y)) / 5; return lerpRGB(rgb(stops[k]), rgb(stops[k + 1]), Math.min(1, f)); };

/** Sky, clouds and the hazy towers behind the row. */
function paintSky(p: Px): void {
  const w = BEACH.width;
  for (let y = 0; y < BEACH.street; y++) for (let x = 0; x < w; x++) p.set(x, y, mixed([0x4fb4ea, 0x8fd4f2, 0xd6f0ee, 0xfde9d2], y / 110, x, y));
  for (let i = 0; i < 17; i++) { // puffs of cloud
    const cx = i * 88 + hash(i, 1) * 50, cy = 12 + hash(i, 2) * 26;
    for (const [dx, r] of [[-12, 5], [-3, 8], [8, 6], [16, 3]]) for (let y = -r; y <= 2; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) p.set(cx + dx + x, cy + y, y < -r * 0.3 ? 0xffffff : 0xe2f3f8);
  }
  for (let i = 0; i < 60; i++) { // towers far behind, bleached by haze
    const x = i * 25 + hash(i, 3) * 12, h = 66 + hash(i, 4) * 60, ww = 14 + hash(i, 5) * 12, c = [0xbfe0ea, 0xcfe3ec, 0xdde2ea][i % 3];
    p.rect(x, BEACH.street - h, ww, h, c); p.rect(x + ww - 3, BEACH.street - h, 3, h, 0xa9cfe0);
    for (let y = BEACH.street - h + 4; y < BEACH.street - 40; y += 5) p.rect(x + 2, y, ww - 6, 1, 0xa9cfe0);
  }
}
function paintRow(p: Px): void {
  let x = 2;
  ROW.forEach((f, i) => { front(p, x, f, i); x += f.w; });
}
/** Sky and buildings, from the top of the map down to the pavement. */
export function paintStreet(p: Px): void { paintSky(p); paintRow(p); }

/** For the 3D street: the fronts on a clear strip, the sky by itself, and each building's size. */
export interface StreetSet { row: HTMLCanvasElement; sky: HTMLCanvasElement; fronts: { x: number; w: number; h: number; wall: number; trim: number; round: boolean }[] }
export function streetSet(): StreetSet {
  const row = new Px(BEACH.width, BEACH.street), sky = new Px(BEACH.width, BEACH.street);
  paintRow(row); paintSky(sky);
  let x = 2;
  const fronts = ROW.map((f) => { const o = { x, w: f.w - 6, h: f.h, wall: f.wall, trim: f.trim, round: !!f.round }; x += f.w; return o; });
  return { row: row.canvas(), sky: sky.canvas(), fronts };
}
