// One surfboard, any size. The outline, decal and fin geometry here is shared by the big board on the
// shaping stands (workBoard.ts), the picker thumbnails, the rack (rackArt.ts) and the little board that leans
// at the Beach Grill. Coordinates: u runs tail (0) to nose (1); v runs across, -1 to 1 at the widest.
import Phaser from 'phaser';
import { BASE_COLORS, SHAPES, STRIPE_COLORS, type DecalId, type FinId, type ShapeId } from '../../config/surfboardData';
import type { SurfboardDesign } from '../../state/GameState';
import { rgb, type RGB } from '../art';

export const INK = 0x1c2238;
export const FOAM = 0xf4ead2;

// Half-width (fraction of the widest point) at stations along the board.
const PROFILE: Record<ShapeId, [number, number][]> = {
  shortboard: [[0, 0.5], [0.04, 0.62], [0.2, 0.87], [0.42, 1], [0.64, 0.92], [0.82, 0.62], [0.93, 0.3], [1, 0.02]],
  fish: [[0, 0.6], [0.05, 0.7], [0.22, 0.92], [0.45, 1], [0.66, 0.93], [0.83, 0.68], [0.94, 0.36], [1, 0.03]],
  longboard: [[0, 0.44], [0.03, 0.56], [0.2, 0.84], [0.5, 1], [0.78, 0.95], [0.9, 0.79], [0.96, 0.57], [0.99, 0.3], [1, 0.08]],
};
export const NOTCH = 0.13; // the fish's swallow tail

/** Unknown ids (older or edited saves) fall back to something drawable. */
export const shapeOf = (id: string) => SHAPES.find((s) => s.id === id) ?? SHAPES[0];
const decalOf = (id: string): DecalId => (id === 'sunset' ? 'sunset' : 'stripe');
const finsOf = (id: string): FinId => (id === 'single' || id === 'twin' ? id : 'thruster');
export function colorOf(hex: string, fallback: number): number {
  return /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : fallback;
}

/** Smooth monotone interpolation through the stations (no wobble between them). */
export function halfWidth(shape: ShapeId, u: number): number {
  const p = PROFILE[shape];
  if (u <= 0) return p[0][1];
  if (u >= 1) return p[p.length - 1][1];
  let i = 0;
  while (u > p[i + 1][0]) i++;
  const d = (k: number) => (p[k + 1][1] - p[k][1]) / (p[k + 1][0] - p[k][0]);
  const m = (k: number) => {
    if (k === 0) return d(0);
    if (k === p.length - 1) return d(k - 1);
    const a = d(k - 1), b = d(k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = p[i + 1][0] - p[i][0], t = (u - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m(i) + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m(i + 1);
}

export function insideBoard(shape: ShapeId, u: number, v: number): boolean {
  if (u < 0 || u > 1 || Math.abs(v) > halfWidth(shape, u) * 0.985) return false;
  return shape !== 'fish' || u >= NOTCH * (1 - Math.abs(v) / 0.42);
}

/** Is this point part of the decal? `aspect` = board length / half-width, so the sun stays round. */
export function inDecal(decal: DecalId, u: number, v: number, aspect: number): boolean {
  if (decal === 'stripe') return Math.abs(v) <= 0.27;
  // Nose up, this is a low sun with the sea cutting bars out of its lower half.
  const d = (u - SUN_U) * aspect;
  if (Math.hypot(d, v) > SUN_R) return false;
  return SUN_CUTS.every(([lo, hi]) => d <= lo || d >= hi);
}
export const SUN_U = 0.56;
const SUN_R = 0.76;
const SUN_CUTS = [[-0.16, -0.05], [-0.43, -0.29], [-0.72, -0.57]] as const;

/** On a small sprite the bars would vanish, so the sun keeps two clear ones. */
function tinySun(u: number, v: number, aspect: number): boolean {
  const d = (u - SUN_U) * aspect;
  return Math.hypot(d, v) <= 0.82 && !(d < -0.08 && d > -0.28) && !(d < -0.46 && d > -0.64);
}

const FIN_SPOTS: Record<FinId, [u: number, v: number][]> = {
  single: [[0.13, 0]],
  twin: [[0.17, -0.5], [0.17, 0.5]],
  thruster: [[0.19, -0.56], [0.19, 0.56], [0.09, 0]],
};

/** Where the fins sit. A swallow tail has no foam in the middle, so a centre fin moves forward. */
export const finSpots = (shape: ShapeId, fins: FinId): [u: number, v: number][] =>
  FIN_SPOTS[fins].map(([u, v]) => [shape === 'fish' ? (v ? u + 0.04 : 0.2) : u, v]);

/** Mix two colors and give the pixel-art hue shift: shadows lean blue, lights lean warm. */
export function tone(c: number, k: number): RGB {
  const [r, g, b] = rgb(c);
  const to: RGB = k < 0 ? [30, 34, 84] : [255, 250, 226];
  const t = Math.min(1, Math.abs(k));
  return [Math.round(r + (to[0] - r) * t), Math.round(g + (to[1] - g) * t), Math.round(b + (to[2] - b) * t)];
}

export interface BoardPlace {
  /** Centre of the board, and its length, in px of the target canvas. */
  cx: number; cy: number; len: number;
  /** Lean from upright (nose up) in degrees, clockwise. 90 lies flat with the nose to the right. */
  angle?: number;
  /** Half-width in px; default keeps the shape's real proportions, a touch wider when tiny. */
  half?: number;
}

// ---------- freehand paint snapshots (v0.8) ----------
// A painted board is stored as a small RGB565 picture in board space: ART_ROWS rows from nose (u = 1) to
// tail (u = 0), ART_COLS columns across (v = -1 to 1), base64. About 14 KB, and it decodes without waiting.
export const ART_COLS = 32, ART_ROWS = 160;

/** Take a snapshot. `at` returns the color at a point of the board (paint over foam, already blended). */
export function encodeBoardArt(at: (u: number, v: number) => number): string {
  let bin = '';
  for (let r = 0; r < ART_ROWS; r++) for (let c = 0; c < ART_COLS; c++) {
    const p = at(1 - (r + 0.5) / ART_ROWS, ((c + 0.5) / ART_COLS) * 2 - 1);
    const v = ((p >> 8) & 0xf800) | ((p >> 5) & 0x7e0) | ((p >> 3) & 0x1f);
    bin += String.fromCharCode(v >> 8, v & 255);
  }
  return btoa(bin);
}
const decoded = new Map<string, { px: Uint32Array | null; id: number }>();
function artOf(art: string): { px: Uint32Array | null; id: number } {
  let hit = decoded.get(art);
  if (hit) return hit;
  let px: Uint32Array | null = null;
  try {
    const bin = atob(art);
    if (bin.length === ART_COLS * ART_ROWS * 2) {
      px = new Uint32Array(ART_COLS * ART_ROWS);
      for (let i = 0; i < px.length; i++) {
        const v = (bin.charCodeAt(i * 2) << 8) | bin.charCodeAt(i * 2 + 1);
        const r = (v >> 11) & 31, g = (v >> 5) & 63, b = v & 31;
        px[i] = (((r << 3) | (r >> 2)) << 16) | (((g << 2) | (g >> 4)) << 8) | ((b << 3) | (b >> 2));
      }
    }
  } catch { /* a damaged snapshot falls back to the base color and decal */ }
  decoded.set(art, hit = { px, id: decoded.size + 1 });
  return hit;
}
const artKey = (art: string) => `art${artOf(art).id}`;
/** Color of a snapshot at a point of the board, or null if there is no usable snapshot. */
export function sampleBoardArt(art: string | undefined, u: number, v: number): number | null {
  const px = art ? artOf(art).px : null;
  if (!px) return null;
  const r = Math.max(0, Math.min(ART_ROWS - 1, Math.floor((1 - u) * ART_ROWS))), c = Math.max(0, Math.min(ART_COLS - 1, Math.floor(((v + 1) / 2) * ART_COLS)));
  return px[r * ART_COLS + c];
}

/** Draw a finished board in crisp pixels. Works from about 16 px long. */
export function drawBoard(ctx: CanvasRenderingContext2D, design: SurfboardDesign, at: BoardPlace, bare = false): void {
  const s = shapeOf(design.shape), decal = decalOf(design.decal);
  const base = bare ? FOAM : colorOf(design.baseColor, parseInt(BASE_COLORS[0].hex.slice(1), 16));
  const stripe = colorOf(design.stripeColor, parseInt(STRIPE_COLORS[0].hex.slice(1), 16));
  const len = at.len, half = at.half ?? Math.max(3.5, (s.half / s.len) * len * (len < 90 ? 1.35 : 1));
  const a = ((at.angle ?? 0) * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a);
  const tiny = half < 12;
  const aspect = len / half, R = Math.ceil(len / 2 + 3);
  const uv = (x: number, y: number): [number, number] => [(x * sin - y * cos) / len + 0.5, (x * cos + y * sin) / half];
  const put = (x: number, y: number, c: RGB) => { ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.fillRect(x, y, 1, 1); };
  const ox = Math.round(at.cx), oy = Math.round(at.cy);
  const inside = (x: number, y: number) => { const [u, v] = uv(x, y); return insideBoard(s.id, u, v); };
  const nose = rgb(INK);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const [u, v] = uv(x, y);
    if (!insideBoard(s.id, u, v)) {
      if (inside(x + 1, y) || inside(x - 1, y) || inside(x, y + 1) || inside(x, y - 1)) put(ox + x, oy + y, nose);
      continue;
    }
    const w = halfWidth(s.id, u), rail = v / Math.max(0.2, w); // -1 lit rail, 1 shaded rail
    const onDecal = !bare && (tiny && decal === 'sunset' ? tinySun(u, v, aspect) : inDecal(decal, u, v, aspect));
    let k = rail > 0.62 ? -0.3 : rail < -0.66 ? 0.28 : 0;
    if (!bare && rail > -0.5 && rail < -0.5 + 2.2 / half && u > 0.2 && u < 0.86) k = 0.62; // wax shine
    put(ox + x, oy + y, tone((bare ? null : sampleBoardArt(design.art, u, v)) ?? (onDecal ? stripe : base), k));
  }
  if (bare) return;
  // Fins stand proud of the tail as small dark blades.
  const fl = Math.max(2, len * 0.085), fw = Math.max(1, half * 0.16);
  for (const [fu, fv] of finSpots(s.id, finsOf(design.fins))) {
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const [u, v] = uv(x, y), du = (u - fu) * len, dv = (v - fv) * half;
      if (Math.abs(du) <= fl / 2 && Math.abs(dv) <= fw * (0.55 + 0.45 * (0.5 - du / fl))) put(ox + x, oy + y, dv < 0 && fw > 1.5 ? [92, 104, 138] : nose);
    }
  }
}

/** Every pixel of a board's paint, sampled in board space, whatever its shape and whether or not it was painted by hand. */
export function boardPaintwork(d: SurfboardDesign): number[] {
  const { id, len, half } = shapeOf(d.shape), base = colorOf(d.baseColor, parseInt(BASE_COLORS[0].hex.slice(1), 16)), stripe = colorOf(d.stripeColor, parseInt(STRIPE_COLORS[0].hex.slice(1), 16)), out: number[] = [];
  for (let r = 0; r < ART_ROWS; r++) for (let c = 0; c < ART_COLS; c++) {
    const u = 1 - (r + 0.5) / ART_ROWS, v = ((c + 0.5) / ART_COLS) * 2 - 1;
    if (insideBoard(id, u, v)) out.push(sampleBoardArt(d.art, u, v) ?? (inDecal(decalOf(d.decal), u, v, len / half) ? stripe : base));
  }
  return out;
}

export const designKey = (d: SurfboardDesign) => [d.shape, d.baseColor, d.stripeColor, d.decal, d.fins, d.art ? artKey(d.art) : ''].join('|');

/** A design's drawn length where a longboard would be `len`. */
export function boardLen(d: SurfboardDesign, len: number): number {
  const id = shapeOf(d.shape).id;
  return Math.round(len * (id === 'fish' ? 0.86 : id === 'shortboard' ? 0.94 : 1));
}

/** The latest custom board as an image leaning at `angle`, its tail resting on (x, footY). */
export function addLeaningBoard(scene: Phaser.Scene, d: SurfboardDesign, o: { x: number; footY: number; len: number; angle: number; night?: boolean }): Phaser.GameObjects.Image {
  const len = boardLen(d, o.len);
  const key = `lean-board|${designKey(d)}|${len}|${o.angle}`;
  const w = len + 12, h = len + 12;
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, w, h)!;
    drawBoard(tex.getContext(), d, { cx: w / 2, cy: h / 2, len, angle: o.angle });
    tex.refresh();
  }
  const a = (o.angle * Math.PI) / 180;
  // Tail end sits on the foot point.
  const img = scene.add.image(Math.round(o.x + (Math.sin(a) * len) / 2 - w / 2), Math.round(o.footY - (Math.cos(a) * len) / 2 - h / 2), key).setOrigin(0);
  if (o.night) img.setTint(0xc4b4d8);
  return img;
}

/** A small board picture for a DOM button, nose to the right. */
export function boardThumb(d: SurfboardDesign, len: number, bare: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = len + 6; c.height = Math.ceil(len * 0.36) + 4;
  drawBoard(c.getContext('2d')!, d, { cx: c.width / 2 - 1, cy: c.height / 2, len, angle: 90 }, bare);
  return c;
}

/** Fin layout diagram: the tail of a board from below. */
export function finThumb(fins: FinId): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 26; c.height = 16;
  const ctx = c.getContext('2d')!;
  const dot = (x: number, y: number, w: number, h: number, col: number) => { ctx.fillStyle = `#${col.toString(16).padStart(6, '0')}`; ctx.fillRect(x, y, w, h); };
  for (let x = 1; x < 26; x++) { const hw = Math.min(7, 4 + Math.floor(x / 4)); dot(x, 8 - hw, 1, hw * 2, INK); if (x > 1) dot(x, 9 - hw, 1, hw * 2 - 2, FOAM); }
  const spots: [number, number][] = fins === 'single' ? [[7, 7]] : fins === 'twin' ? [[9, 4], [9, 10]] : [[11, 3], [11, 11], [4, 7]];
  for (const [x, y] of spots) { dot(x, y, 7, 2, INK); dot(x + 2, y, 4, 1, 0x5c688a); }
  return c;
}
