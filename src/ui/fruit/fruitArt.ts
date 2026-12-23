// The ten juicing fruits as crisp 24x24 pixel icons, whole and cut in half (v0.8). Painted from
// simple shapes with a lit top-left, a shaded rim and a dark outline. Usable as textures or DOM images.
import { FRUITS, fruitById, type FruitDef, type FruitId } from '../../config/fruitStandData';
import { lerpRGB, rgb } from '../art';
import { Px, hash } from '../hallabong/px';

export const FRUIT_PX = 24;
const C = FRUIT_PX / 2 - 0.5;
const mix = (a: number, b: number, t: number): number => { const c = lerpRGB(rgb(a), rgb(b), t); return (c[0] << 16) | (c[1] << 8) | c[2]; };
const lit = (c: number, t: number) => mix(c, 0xfff6d8, t);
const dark = (c: number, t: number) => mix(c, 0x2a1230, t);
const INK = 0x2a1420, LEAF = 0x4aa03c, LEAF_HI = 0x86d052, LEAF_LO = 0x2c6e34;

/** Is the point inside, and how far out it is (0 centre, 1 rim). */
type Shape = (x: number, y: number) => number;
const oval = (cx: number, cy: number, rx: number, ry: number): Shape => (x, y) => Math.hypot((x - cx) / rx, (y - cy) / ry);
const SHAPES: Record<FruitId, Shape> = {
  pineapple: oval(C, 15, 6.6, 7.6),
  coconut: oval(C, 12.5, 9.2, 9),
  mango: (x, y) => { const a = -0.6, dx = x - C, dy = y - 12.5, u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a); return Math.hypot(u / 10, v / (7.4 - u * 0.12)); },
  tangerine: oval(C, 13.5, 9.4, 8),
  strawberry: (x, y) => { const t = (y - 6) / 16; if (t < 0) return 9; return Math.max(Math.abs(x - C) / Math.max(0.5, 8.6 * Math.sqrt(Math.max(0, 1 - t ** 1.7))), t > 1 ? 9 : t * 0.98); },
  watermelon: oval(C, 12.5, 10, 9.4),
  passionfruit: oval(C, 13, 8.6, 8.4),
  lime: (x, y) => Math.min(Math.hypot((x - C) / 9, (y - 13) / 7.4), Math.hypot((x - 20.6) / 2.2, (y - 13) / 1.9)),
  guava: (x, y) => { const w = y < 10 ? 5 + (y - 4) * 0.62 : 8.7; return Math.hypot((x - C) / w, (y - 13.5) / 8.7); },
  peach: oval(C, 13.5, 9.2, 8.2),
};

function body(p: Px, f: FruitDef, tint: (x: number, y: number, d: number) => number): void {
  const s = SHAPES[f.id];
  for (let y = 0; y < FRUIT_PX; y++) for (let x = 0; x < FRUIT_PX; x++) {
    const d = s(x, y);
    if (d > 1) continue;
    const l = -(x - C) * 0.5 - (y - 12.5) * 0.85; // light comes from the top left
    const c = tint(x, y, d);
    p.set(x, y, d > 0.8 && l < 0 ? dark(c, 0.34) : l > 5.2 && d < 0.86 ? lit(c, 0.42) : l > 1.5 ? lit(c, 0.14) : l < -5 ? dark(c, 0.2) : c);
  }
}
const leaf = (p: Px, pts: [number, number][], c = LEAF) => pts.forEach(([x, y]) => p.set(x, y, c));

function whole(f: FruitDef): Px {
  const p = new Px(FRUIT_PX, FRUIT_PX), k = f.skin;
  switch (f.id) {
    case 'pineapple':
      body(p, f, (x, y) => ((x + y) % 4 === 0 || (x - y + 40) % 4 === 0 ? dark(k, 0.36) : (x + y) % 4 === 2 && (x - y + 40) % 4 === 2 ? lit(k, 0.5) : k));
      for (const [dx, top, lean] of [[0, 0, 0], [-2, 2, -0.35], [2, 2, 0.35], [-4, 4, -0.5], [4, 4, 0.5]] as const) for (let y = top; y < 9; y++) {
        const x = C + dx + (8 - y) * lean;
        p.rect(Math.round(x - 0.4), y, y > top + 1 ? 2 : 1, 1, (y + dx) % 3 === 0 ? LEAF_HI : dx > 0 ? LEAF_LO : LEAF);
      }
      break;
    case 'coconut':
      body(p, f, (x, y) => (hash(Math.floor(x / 3), y) > 0.68 ? dark(k, 0.3) : hash(x, y * 3) > 0.86 ? lit(k, 0.35) : k));
      for (const [x, y] of [[9, 8], [14, 8], [11, 12]]) { p.ellipse(x + 0.5, y + 0.5, 1.5, 1.5, 0x2c1712); p.set(x, y, 0x54301e); }
      break;
    case 'mango':
      body(p, f, (x, y) => mix(mix(0xe2453a, k, Math.min(1, Math.max(0, (x + y - 13) / 9))), 0xffc23a, Math.min(1, Math.max(0, (x + y - 23) / 9))));
      p.rect(17, 3, 2, 2, 0x6a4424); leaf(p, [[14, 3], [15, 2], [16, 2], [13, 4], [14, 4], [15, 3], [16, 3]], LEAF); leaf(p, [[14, 3], [15, 2]], LEAF_HI);
      break;
    case 'tangerine':
      body(p, f, (x, y, d) => (hash(x, y) > 0.9 && d < 0.85 ? dark(k, 0.16) : k));
      p.ellipse(C, 6, 2.6, 1.3, dark(k, 0.18)); p.rect(11, 3, 2, 3, LEAF_LO);
      leaf(p, [[13, 3], [14, 2], [15, 2], [16, 2], [17, 3], [14, 3], [15, 3], [16, 3], [15, 4], [16, 4]]); leaf(p, [[14, 2], [15, 2], [16, 2]], LEAF_HI);
      break;
    case 'strawberry':
      body(p, f, (x, y) => (y > 8 && (y % 4 === 1 ? (x + 1) % 5 === 0 : y % 4 === 3 && (x + 3) % 5 === 0) ? 0xffe07a : k));
      for (let x = 4; x <= 19; x++) { const h = [2, 1, 3, 2][x % 4]; p.rect(x, 6 - (Math.abs(x - C) < 4 ? 1 : 0), 1, h, x % 4 === 2 ? LEAF_HI : LEAF); }
      p.rect(11, 2, 2, 4, LEAF_LO);
      break;
    case 'watermelon':
      body(p, f, (x, y) => { const m = Math.abs(((x - C) / Math.max(0.35, Math.sqrt(Math.max(0, 1 - ((y - 12.5) / 9.6) ** 2)))) / 4 + Math.sin(y * 1.1) * 0.13) % 1; return m < 0.36 ? 0x1d5a30 : 0x6fc04c; });
      p.rect(11, 2, 2, 2, 0x8a7a34);
      break;
    case 'passionfruit':
      body(p, f, (x, y, d) => (d < 0.85 && hash(x, y) > 0.9 ? lit(k, 0.3) : k));
      p.rect(11, 3, 2, 3, 0x7a8a3a); p.rect(9, 5, 6, 1, LEAF_LO);
      break;
    case 'lime':
      body(p, f, (x, y, d) => (d < 0.88 && hash(x, y) > 0.86 ? dark(k, 0.16) : k));
      p.rect(2, 12, 2, 2, 0x8a7a34);
      break;
    case 'guava':
      body(p, f, (x, y, d) => (d < 0.9 && hash(x, y) > 0.92 ? dark(k, 0.2) : k));
      p.rect(9, 21, 5, 1, 0x5a5a2c); p.rect(11, 2, 2, 3, 0x6a4424); leaf(p, [[13, 3], [14, 2], [15, 2], [16, 3], [14, 3], [15, 3]]); leaf(p, [[14, 2], [15, 2]], LEAF_HI);
      break;
    case 'peach':
      body(p, f, (x, y) => mix(0xee5a5a, k, Math.min(1, Math.max(0, Math.hypot(x - 16, y - 10) / 9))));
      for (let y = 6; y < 16; y++) p.set(12 - Math.round(Math.sin((y - 5) / 4) * 1.4), y, 0xc24a48, 0.7);
      p.rect(11, 3, 2, 3, 0x6a4424); leaf(p, [[13, 4], [14, 3], [15, 2], [16, 2], [17, 2], [14, 4], [15, 3], [16, 3], [15, 4]]); leaf(p, [[15, 2], [16, 2], [17, 2]], LEAF_HI);
      break;
  }
  p.outline(INK);
  return p;
}

/** The cut face, looking straight at it. */
function half(f: FruitDef): Px {
  const p = new Px(FRUIT_PX, FRUIT_PX), long = f.id === 'pineapple' || f.id === 'mango', rx = long ? 8 : 9.4, ry = long ? 10 : 9.4;
  const rind = f.id === 'watermelon' ? 0.86 : f.id === 'coconut' ? 0.82 : f.id === 'passionfruit' ? 0.8 : f.id === 'strawberry' || f.id === 'peach' ? 0.93 : 0.88;
  for (let y = 0; y < FRUIT_PX; y++) for (let x = 0; x < FRUIT_PX; x++) {
    const dx = (x - C) / rx, dy = (y - C) / ry, d = Math.hypot(dx, dy);
    if (d > 1) continue;
    const a = (Math.atan2(dy, dx) / (Math.PI * 2)) + 0.5;
    let c = d > rind ? f.skin : f.flesh;
    if (d <= rind) switch (f.id) {
      case 'tangerine': case 'lime': {
        const seg = Math.abs(a * 8 - Math.round(a * 8)) * d;
        c = d > rind - 0.1 || seg < 0.055 || d < 0.1 ? (f.id === 'lime' ? 0xf0fbd0 : 0xfff0c8) : f.flesh; break;
      }
      case 'coconut': c = d > 0.52 ? 0xffffff : d > 0.44 ? 0xd8d2bc : 0xe9f4f2; break;
      case 'watermelon': c = d > 0.77 ? 0xe4f6c0 : d > 0.3 && d < 0.6 && Math.abs(((a * 9) % 1) - 0.5) < 0.09 + (0.6 - d) * 0.1 ? 0x35161c : f.flesh; break;
      case 'passionfruit': c = d > 0.66 ? 0xf8e8ea : hash(Math.floor(x / 2), Math.floor(y / 2)) > 0.66 ? 0x33241c : f.flesh; break;
      case 'guava': c = d > 0.76 ? 0xffe8d8 : d < 0.42 && hash(x, y) > 0.72 ? 0xfff0c0 : f.flesh; break;
      case 'strawberry': c = d < 0.28 ? 0xfff0ea : d > 0.72 ? 0xf4545e : Math.abs(((a * 12) % 1) - 0.5) < 0.1 ? 0xffd0cc : f.flesh; break;
      case 'peach': c = d < 0.36 ? (hash(x, y) > 0.5 ? 0x8a4a2c : 0x6a3422) : d < 0.48 ? 0xf0605a : f.flesh; break;
      case 'mango': c = Math.hypot(dx * 1.5, dy) < 0.5 ? 0xffe0a0 : f.flesh; break;
      case 'pineapple': c = d < 0.24 ? 0xfff2b0 : Math.abs(((a * 14) % 1) - 0.5) < 0.12 && d > 0.34 ? 0xf0b62e : f.flesh; break;
    }
    const l = -dx - dy;
    p.set(x, y, d > rind && l < -0.4 ? dark(c, 0.3) : d < rind && l > 0.75 && d > 0.45 ? lit(c, 0.35) : c);
  }
  p.outline(INK);
  return p;
}

const cache = new Map<string, HTMLCanvasElement>();
const once = (key: string, paint: () => Px) => { let c = cache.get(key); if (!c) cache.set(key, c = paint().canvas()); return c; };
/** 24x24 canvases, shared: don't draw into them. */
export const fruitIcon = (id: string): HTMLCanvasElement => once(`w-${fruitById(id).id}`, () => whole(fruitById(id)));
export const fruitHalf = (id: string): HTMLCanvasElement => once(`h-${fruitById(id).id}`, () => half(fruitById(id)));
export const ALL_FRUIT_IDS: FruitId[] = FRUITS.map((f) => f.id);
