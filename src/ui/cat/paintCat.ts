// Shaded cat sprites, two pixels per world unit. A cat is a handful of rounded solids (ellipsoids and
// tapered tubes); every pixel takes the nearest one, its slope picks one of the fur tones and its place
// on that part picks the marking. Breed, size, pattern and coat are only numbers, so the same cat is the
// same cat in every pose. No DOM or Phaser in here.
import { BREEDS, COAT_COLORS, EXPRESSIONS, PATTERN_COLORS, PATTERNS, SIZES, type CatCosmetics, type EarStyle, type ExpressionId, type FaceStyle, type PatternId, type TailStyle } from '../../config/catCosmeticsData';
import { clamp, dot, hash, ink, luma, mix, noise, type Raster, raster, smooth, tone } from '../fish/raster';

export type CatBody = 'sit' | 'walk' | 'nap' | 'stand' | 'bow' | 'arch' | 'run' | 'skid' | 'crouch' | 'pounce' | 'belly' | 'loaf' | 'eat';
export type CatEyes = 'open' | 'half' | 'shut' | 'happy' | 'wide';
export interface CatView {
  body: CatBody;
  eyes: CatEyes;
  look: -1 | 0 | 1; // where the pupils and nose point
  mouth: boolean;
  blush: boolean;
  tail: number; // 0..7, one full swish
  breath: number; // 0..2
  gait: number; // 0..7, one full stride, or one wiggle, chew or kick in the poses that have one
  ear: 0 | 1; // one ear flicked
  reach: boolean; // sitting with a paw out (holding the fishing stick)
  sniff: boolean; // walking pose, nose to the planks
  back: boolean; // looking over the shoulder
}
export const REST: CatView = { body: 'sit', eyes: 'open', look: 0, mouth: false, blush: false, tail: 0, breath: 0, gait: 0, ear: 0, reach: false, sniff: false, back: false };

/** Everything the painter needs to know about one cat. */
export interface CatBuild {
  key: string;
  coat: number; soft: number; paw: number; mark: number; mark2: number; skin: number; iris: number;
  ears: EarStyle; tail: TailStyle; face: FaceStyle; pattern: PatternId;
  fluff: number; // 0..3
  bald: boolean;
  scale: number; wide: number; // whole cat, and how much rounder the body is
  head: number; // head size against the body
  rim?: number; // evening light on the side facing left
  expression?: ExpressionId; // the player's cat only
  collar?: boolean; // red, with a gold bell
  hat?: boolean; // straw, with a red band
}

/** A look that carries what he wears with it, for painters that take only a look. */
export type CollaredLook = CatCosmetics & { collar?: boolean; hat?: boolean };

export function buildCat(l: CollaredLook, collar = !!l.collar): CatBuild {
  const b = BREEDS[l.breed], size = SIZES[l.size], pat = PATTERN_COLORS[l.patternColor];
  const coat = b.hairless ? mix(COAT_COLORS[l.coat].color, 0xe6b4a4, 0.5) : COAT_COLORS[l.coat].color, black = luma(coat) < 0.26, ptn = PATTERNS[l.pattern].id as PatternId;
  return {
    key: `${l.breed}.${l.size}.${l.coat}.${l.pattern}.${l.patternColor}.${l.expression}${collar ? '.collar' : ''}${l.hat ? '.hat' : ''}`,
    coat, soft: black ? mix(coat, 0xffffff, 0.2) : mix(coat, 0xfff8ec, 0.5), paw: black ? mix(coat, 0xffffff, ptn === 'solid' ? 0.12 : 0.7) : mix(coat, 0xfffaf0, ptn === 'solid' ? 0.4 : 0.72),
    mark: pat.color, mark2: luma(pat.color) < 0.3 ? 0xd8782a : 0x35303c, skin: b.hairless ? 0xe88e92 : 0xf29aa0, iris: b.eye,
    ears: b.ears, tail: b.tail, face: b.face, pattern: ptn, bald: !!b.hairless,
    fluff: b.hairless ? 0 : Math.min(3, b.fluff + size.fluff),
    scale: size.scale, wide: size.wide * (b.hairless || b.face === 'wedge' ? 0.92 : 1), head: size.head, expression: EXPRESSIONS[l.expression].id, collar, hat: l.hat,
  };
}

/** Where a held-out paw is, in world units from the middle of the paws. */
export const reachPaw = (c: CatBuild): { x: number; y: number } => ({ x: -5.3 * c.scale, y: -6.8 * c.scale });

/** The girlfriend: a sleek black cat with amber eyes, lit by the setting sun. */
export const QUEEN: CatBuild = {
  key: 'queen', coat: 0x2b2840, soft: 0x3a3654, paw: 0x3a3654, mark: 0x2b2840, mark2: 0x2b2840, skin: 0xc87890, iris: 0xffc23a,
  ears: 'pointed', tail: 'thin', face: 'wedge', pattern: 'solid', fluff: 0, bald: false, scale: 0.92, wide: 0.86, head: 0.95, rim: 0xf08a7a,
};

// ---------- expressions ----------
/**
 * A resting face, one character per pixel. Eyes are the one on the right, inner corner first, and are mirrored
 * for the other; row 0 of a normal eye is `eyeTop` rows down. The mouth hangs from two pixels under the nose.
 *   x line   f lid   I shaded iris   i iris   l lit iris   m inside of the mouth   t tongue   w tooth
 */
interface Mood { eyeTop: number; eye: string[]; /** Left, top, width, height in the eye. */ pupil: [number, number, number, number]; mouth: string[]; }
const MOODS: Record<Exclude<ExpressionId, 'normal'>, Mood> = {
  happy: {
    eyeTop: 1, pupil: [2, 2, 2, 2],
    eye: ['.xxxx.', 'xxIIxx', 'xiiiix', 'xiiiix', 'xxffxx', 'xf..fx'],
    mouth: ['x..x..x', 'xmmmmmx', '.mtttm.', '..xxx..'],
  },
  angry: {
    eyeTop: 2, pupil: [3, 3, 1, 3],
    eye: ['....xx', '..xxxx', 'xxxxxx', 'xxxIIx', '.xiiix', '..xiix', '...ll.'],
    mouth: ['.xxxxx.', 'xwmmmwx', 'x.....x'],
  },
  grumpy: {
    eyeTop: 1, pupil: [2, 4, 2, 2],
    eye: ['xxxxx.', 'ffffff', 'ffffff', 'xxxxxx', 'xiiiix', '.llll.'],
    mouth: ['..xxx..', '.x...x.', 'x.....x'],
  },
  'big-eyes': {
    eyeTop: 2, pupil: [2, 2, 3, 4],
    eye: ['..xxx..', '.xIIIx.', 'xIIIIIx', 'xiiiiix', 'xiiiiix', 'xiiiiix', '.xlllx.'],
    mouth: ['.x.', 'xtx', '.x.'],
  },
};

// ---------- solids ----------
type PartId = 'body' | 'chest' | 'leg' | 'paw' | 'head' | 'muzzle' | 'tail' | 'ear' | 'collar' | 'bell';
interface Solid {
  part: PartId; group: number; // a crease is drawn between groups
  /** Height toward the viewer at (x, y), or null outside. Fills `hit`. */
  at(x: number, y: number): number | null;
  box: [number, number, number, number]; // left, top, right, bottom
  dim?: number; // tones darker (far legs)
}
/** The last hit: surface slope and place on the part (-1..1 across and down, or 0..1 along a tube). */
const hit = { nx: 0, ny: 0, nz: 1, u: 0, v: 0 };

/** Ragged edge for long fur: tufts around the outline. */
const tufts = (a: number, n: number, seed: number) => { const f = (a / 6.2832 + 0.5) * n, i = Math.floor(f), s = f - i; return (1 - Math.abs(s * 2 - 1)) * (0.55 + 0.45 * hash(i, seed)); };

function ball(part: PartId, group: number, x: number, y: number, z: number, rx: number, ry: number, o: { rz?: number; fur?: number; rot?: number; dim?: number } = {}): Solid {
  const rz = o.rz ?? Math.min(rx, ry), c = Math.cos(o.rot ?? 0), s = Math.sin(o.rot ?? 0);
  const m = Math.max(rx, ry) * (1 + (o.fur ?? 0) * 0.3);
  return { part, group, dim: o.dim, box: [x - m, y - m, x + m, y + m], at(px, py) {
    const X = px - x, Y = py - y, u = (X * c + Y * s) / rx, v = (-X * s + Y * c) / ry;
    let d = Math.hypot(u, v); if (o.fur) d *= 1 - o.fur * (tufts(Math.atan2(v, u), Math.round((rx + ry) * 0.9), group) - 0.3) * 0.28;
    if (d >= 1) return null;
    const h = Math.sqrt(1 - d * d), nx = u / rx, ny = v / ry, nz = h / rz, m = Math.hypot(nx, ny, nz);
    hit.nx = (nx * c - ny * s) / m; hit.ny = (nx * s + ny * c) / m; hit.nz = nz / m; hit.u = u; hit.v = v;
    return z + rz * h;
  } };
}
/** A tapered tube through points [x, y, radius], smooth between them. */
function tube(part: PartId, group: number, z: number, pts: number[][], o: { fur?: number; dim?: number } = {}): Solid {
  const seg: number[][] = [], n = pts.length;
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 6; k++) {
    const at = (c: number) => { const p0 = (pts[i - 1] ?? pts[i])[c], p1 = pts[i][c], p2 = pts[i + 1][c], p3 = (pts[i + 2] ?? pts[i + 1])[c], t = k / 6; return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); };
    seg.push([at(0), at(1), at(2)]);
  }
  seg.push(pts[n - 1]);
  const m = Math.max(...pts.map((p) => p[2])) * (1 + (o.fur ?? 0) * 0.3), box: Solid['box'] = [Math.min(...seg.map((p) => p[0])) - m, Math.min(...seg.map((p) => p[1])) - m, Math.max(...seg.map((p) => p[0])) + m, Math.max(...seg.map((p) => p[1])) + m];
  return { part, group, dim: o.dim, box, at(px, py) {
    let best = 1, bx = 0, by = 0, br = 1, bt = 0;
    for (let i = 0; i < seg.length - 1; i++) {
      const [x0, y0, r0] = seg[i], [x1, y1, r1] = seg[i + 1], dx = x1 - x0, dy = y1 - y0, t = clamp(((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy || 1));
      let r = r0 + (r1 - r0) * t; const ex = px - x0 - dx * t, ey = py - y0 - dy * t, along = (i + t) / (seg.length - 1);
      if (o.fur) r *= 1 + o.fur * 0.3 * (tufts(along * 6.28 + Math.sign(ex * dy - ey * dx) * 0.4, 9, group) - 0.3);
      const d = Math.hypot(ex, ey) / r; if (d < best) { best = d; bx = ex / r; by = ey / r; br = r; bt = along; }
    }
    if (best >= 1) return null;
    const h = Math.sqrt(1 - best * best); hit.nx = bx; hit.ny = by; hit.nz = h; hit.u = bt; hit.v = by;
    return z + br * h;
  } };
}

interface Head { x: number; y: number; z: number; r: number; turn: number; tilt: number; }
/** Where a finished sprite's pixels start, against the middle of the paws. */
export interface CatSprite { px: Raster; ox: number; oy: number; }

const W = 76, H = 60, CX = 38, FLOOR = 56;

export function paintCat(c: CatBuild, v: CatView): CatSprite {
  const S = c.scale, wide = c.wide, fur = c.fluff * 0.5, solids: Solid[] = [];
  const B = (part: PartId, g: number, x: number, y: number, z: number, rx: number, ry: number, o?: Parameters<typeof ball>[7]) => solids.push(ball(part, g, x * S, y * S, z * S, rx * S, ry * S, o));
  const T = (part: PartId, g: number, z: number, pts: number[][], o?: Parameters<typeof tube>[4]) => solids.push(tube(part, g, z * S, pts.map(([x, y, r]) => [x * S, y * S, r * S]), o));
  const thick = c.tail === 'plume' ? 1.55 : c.tail === 'thin' ? 0.68 : 1, tuft = c.tail === 'plume' ? Math.max(1.2, fur) : fur * 0.8;
  const sw = Math.sin((v.tail / 8) * Math.PI * 2), sw2 = Math.cos((v.tail / 8) * Math.PI * 2), up = v.breath * 0.35, legK = 0.92 + wide * 0.08;
  const wf = Math.sqrt(wide);
  let head: Head;
  /** The collar's arc, left to right around the throat. */
  let neck: number[][] = [];
  const LIMB = (g: number, z: number, pts: number[][], far = false) => {
    const [x, y] = pts[pts.length - 1], dim = far ? 1.2 : 0, thickness = [3.6 * legK, 2.6 * legK, 2.05];
    T('leg', g, z, pts.map(([px, py], i) => [px, py, thickness[Math.min(2, i)]]), { dim }); B('paw', g, x + 0.9, y + 0.2, z + 1.4, 2.8, 1.8, { dim });
  };

  if (v.body === 'sit') {
    const w = wide;
    T('tail', 1, -6, [[5 * w, -3, 2.4 * thick], [11 * w, -2.6, 2.4 * thick], [14.4 * w + sw * 0.6, -6.4, 2.3 * thick], [14 * w + sw * 1.8, -11.4, 2.1 * thick], [15.4 * w + sw * 3.4, -15.6 + sw2, 1.5 * thick]], { fur: tuft });
    B('body', 2, -6.2 * w, -6.4, -1, 5.8 * w, 6.6, { fur }); B('body', 3, 6.2 * w, -6.4, -1, 5.8 * w, 6.6, { fur });
    B('body', 4, 0, -11.5 - up * 0.5, 0, 8 * w, 10.4 + up * 0.5, { rz: 6, fur: fur * 0.7 });
    B('chest', 4, 0, -14 - up, 2, 6 * w, 7.4, { rz: 5.4, fur: fur * 1.2 });
    B('paw', 5, -7.6 * w, -1.7, 3.4, 3.1, 1.9); B('paw', 6, 7.6 * w, -1.7, 3.4, 3.1, 1.9);
    if (v.reach) T('leg', 7, 7, [[-4 * w, -13.6, 2.9], [-7, -12, 2.5], [-10, -13.4, 2.2]]); else T('leg', 7, 5, [[-3.4 * wf, -11, 2.9], [-3.4 * wf, -6, 2.5], [-3.3 * wf, -2.2, 2.4]]);
    T('leg', 8, 5, [[3.4 * wf, -11, 2.9], [3.4 * wf, -6, 2.5], [3.3 * wf, -2.2, 2.4]]);
    if (v.reach) B('paw', 7, -10.6, -13.6, 9, 2.6, 2.3); else B('paw', 7, -3.5 * wf, -1.8, 7, 3, 2);
    B('paw', 8, 3.5 * wf, -1.8, 7, 3, 2);
    head = { x: 0, y: -23.6 - up * 0.7, z: 8, r: c.head, turn: v.look, tilt: 0 };
  } else if (v.body === 'nap') {
    const w = 0.5 + wide * 0.5, h = 7.6 * (0.6 + wide * 0.4) + up * 1.1;
    B('body', 2, -1.5, -h, 0, 15.5 * w, h, { rz: 8, fur });
    B('body', 3, -9.5 * w, -h * 0.9, 2.5, 8.2 * w, h * 0.92, { rz: 7.5, fur });
    B('leg', 4, 5, -3.2, 5, 5.4, 3.2); B('paw', 4, 16.4 * wf, -1.7, 7.4, 3.2, 1.9); B('paw', 6, 11.4 * wf, -1.5, 9.5, 3, 1.7);
    T('tail', 5, 8.5, [[-15.6 * w, -5, 2.3 * thick], [-14.6 * w, -2.6, 2.3 * thick], [-8, -2 - (thick - 1), 2.2 * thick], [-1, -2.2 - (thick - 1), 2 * thick], [4 + sw * 0.8, -2.8 - (thick - 1) - Math.max(0, sw) * 1.2, 1.5 * thick]], { fur: tuft });
    head = { x: 11.5 * wf, y: -8.2 - up * 0.3, z: 10, r: c.head * 0.94, turn: 0.4, tilt: 0.1 };
  } else if (v.body === 'loaf') {
    const w = 0.35 + wide * 0.65, h = 8.4 * (0.6 + wide * 0.4) + up * 0.8;
    T('tail', 5, 7, [[12.4 * w, -5, 2.4 * thick], [13 * w, -2.4 - (thick - 1), 2.3 * thick], [7, -2.2 - (thick - 1), 2.1 * thick], [1 + sw * 0.7, -2.2 - (thick - 1), 1.6 * thick]], { fur: tuft });
    B('body', 2, 0, -h, 0, 13.4 * w, h, { rz: 8, fur });
    B('chest', 2, -1.4, -7.4, 4, 7 * w, 6, { rz: 5, fur: fur * 1.2 });
    B('paw', 6, -5.4, -1.5, 8, 3.2, 1.6); B('paw', 7, 0.4, -1.5, 8.4, 3.2, 1.6);
    head = { x: -1.4, y: -h * 2 + 0.6, z: 9, r: c.head * 0.97, turn: v.look * 0.8, tilt: 0 };
    neck = [[-7, -h * 2 + 7.6, 1.2], [-1.4, -h * 2 + 10.8, 1.3], [4.2, -h * 2 + 7.6, 1.2]];
  } else if (v.body === 'belly') {
    // On his back, soft side up, with all four paws paddling.
    const w = 0.55 + wide * 0.45, h = 7.8 * (0.55 + wide * 0.45), k = Math.sin((v.gait / 8) * Math.PI * 2), k2 = Math.cos((v.gait / 8) * Math.PI * 2);
    T('tail', 1, -4, [[-14 * w, -5, 2.4 * thick], [-20 * w, -2.6 - (thick - 1), 2.3 * thick], [-26, -2.8 - (thick - 1) - Math.max(0, sw) * 1.4, 2 * thick], [-30, -4.6 - (thick - 1) - Math.max(0, sw) * 3.4, 1.4 * thick]], { fur: tuft });
    B('body', 2, -3, -h, 0, 14.5 * w, h, { rz: 8, fur });
    B('chest', 2, -2, -h * 1.22 - up * 0.5, 4.6, 11 * w, h * 0.66, { rz: 4.4, fur: fur * 0.7 });
    LIMB(10, -4, [[-9.5, -h * 1.5], [-12.6 + k2, -h * 2 - 3], [-10.4 + k2 * 1.6, -h * 2 - 6.6 - k]], true);
    LIMB(11, 6, [[-12, -h * 1.3], [-16.4 - k, -h * 2 - 1], [-15 - k * 1.6, -h * 2 - 5 + k2]]);
    LIMB(12, -4, [[5.6, -h * 1.5], [5 - k, -h * 2 - 2.4], [8.6 - k * 1.4, -h * 2 - 4.4 + k2]], true);
    LIMB(13, 6, [[2.6, -h * 1.45], [1 + k2, -h * 2 - 2], [4.2 + k2 * 1.4, -h * 2 - 4.6 + k]]);
    head = { x: 15.6 * wf, y: -8.4, z: 11, r: c.head * 0.94, turn: 0.4, tilt: 0.3 };
  } else if (v.body === 'run' || v.body === 'pounce') {
    // A gallop: the legs reach out together, then gather under him. The pounce is its longest reach, off the hind paws.
    const leap = v.body === 'pounce', a = (v.gait / 8) * Math.PI * 2, reach = leap ? 1 : Math.cos(a), hang = leap ? 0 : Math.max(0, -Math.cos(a)) * 1.6, w = wide;
    const hip = leap ? -11.6 : -12.4 - hang, sho = leap ? -17.4 : -13 - hang * 0.7, long = 1 + reach * 0.07;
    const rear = (x: number, d: number): number[][] => (leap ? [[x, hip + 2], [x - 5, -6.4], [x - 9.4 + d, -1.9]] : [[x, hip + 2], [x - 1 - reach * 3, -6.6 - hang], [x - reach * 8.6 + d, -1.9 - hang * 1.2 - Math.max(0, Math.sin(a + d)) * 2.4]]);
    const fore = (x: number, d: number): number[][] => (leap ? [[x, sho + 2.4], [x + 6.4, sho + 3 + d * 0.5], [x + 12.4 + d, sho + 4.4 + d]] : [[x, sho + 2.4], [x + 1 + reach * 4, -6.8 - hang], [x + reach * 9 + d, -1.9 - hang * 1.2 - Math.max(0, -Math.sin(a + d)) * 2.4]]);
    LIMB(11, -7, rear(-9 * long, 1.8), true); LIMB(13, -7, fore(8 * long, 1.6), true);
    T('tail', 1, -5, [[-14 * long, hip - 1.4, 2.4 * thick], [-20, hip - 3.4 - sw * 0.8, 2.2 * thick], [-26, hip - 3.6 + sw * 1.4, 2 * thick], [-31.5, hip - 6 + sw * 2.6, 1.4 * thick]], { fur: tuft });
    const rot = Math.atan2(sho - hip, 16);
    B('body', 2, -2.4, (hip + sho) / 2 - 0.4 + (w - 1) * 2, 0, 14.6 * long, 5 + (w - 1) * 6, { rz: 6, fur, rot });
    B('body', 2, -10 * long, hip - 0.4, 0, 6.8, 6.1 * wf, { fur }); B('body', 2, 6.4 * long, sho - 0.4, 0, 6.6, 6.2 * wf, { fur }); B('chest', 2, 10.4 * long, sho + 0.4, 1, 4, 5 * wf, { fur: fur * 1.2 });
    LIMB(10, 5, rear(-10.6 * long, 0)); LIMB(12, 5, fore(6.6 * long, 0));
    const x = 14.4 * long, y = sho - (leap ? 6.6 : 7);
    head = { x, y, z: 9, r: c.head * 0.92, turn: 1.4, tilt: 0 };
  } else if (v.body === 'skid' || v.body === 'crouch' || v.body === 'eat') {
    // Three bends of the side view: braced back on his heels, pressed low with the rump up, or nose down over a meal.
    const skid = v.body === 'skid', eat = v.body === 'eat', w = wide, wag = v.body === 'crouch' ? Math.sin((v.gait / 8) * Math.PI * 2) * 1.5 : 0;
    const hipX = (skid ? -8 : -10) + wag, hip = skid ? -8.6 : eat ? -12.6 : -11.4, sho = skid ? -14 : eat ? -9.6 : -8, low = eat ? 5 : 4.8;
    const hind = (d: number): number[][] => (skid ? [[hipX, hip + 1], [hipX + 6, -4.6], [hipX + 9 + d, -1.8]] : [[hipX - 1 + d * 0.6, hip + 2], [hipX - 3.4 + d, -5.4], [hipX - 0.6 + d, -1.8]]);
    const front = (d: number): number[][] => (skid ? [[5 + d * 0.5, sho + 2], [9.6 + d, -7.4], [14.4 + d, -1.8]] : eat ? [[4.6 + d, sho + 2], [4 + d, -4.6], [5.4 + d, -1.8]] : [[4.4 + d, sho + 2], [2.4 + d, -3.8], [8 + d, -1.8]]);
    LIMB(11, -7, hind(2.4), true); LIMB(13, -7, front(2.4), true);
    if (skid) T('tail', 1, -5, [[-13, -7.4, 2.4 * thick], [-18, -9, 2.2 * thick], [-20.4, -15, 2 * thick], [-17.4 + sw, -21, 1.4 * thick]], { fur: tuft });
    else if (eat) T('tail', 1, -5, [[-14, -12.4, 2.4 * thick], [-19, -9, 2.2 * thick], [-22.6, -5, 2 * thick], [-26 + sw, -4 - Math.max(0, sw) * 2, 1.4 * thick]], { fur: tuft });
    else T('tail', 1, -5, [[-14 + wag, -11, 2.4 * thick], [-19, -8, 2.2 * thick], [-24, -4.6 - Math.max(0, sw), 2 * thick], [-29, -5.4 - Math.max(0, sw) * 4, 1.4 * thick]], { fur: tuft });
    B('body', 2, (hipX + 5) / 2 - 0.4, (hip + sho) / 2 + 0.4, 0, 12.4, low + (w - 1) * 5, { rz: 6, fur, rot: Math.atan2(sho - hip, 5 - hipX) });
    B('body', 2, hipX, hip - 0.4, 0, 6.9, 6.5 * wf, { fur }); B('body', 2, 5, sho - 0.2, 0, 6.6, (skid ? 6.4 : 5.8) * wf, { fur }); B('chest', 2, 9, sho + 0.2, 1, 4, 5 * wf, { fur: fur * 1.2 });
    LIMB(10, 5, hind(0)); LIMB(12, 5, front(0));
    const x = skid ? 10 : eat ? 14.4 : 14, y = skid ? -22.4 : eat ? -11.4 + (v.gait & 1) : -13.4;
    head = { x, y, z: 10, r: c.head * 0.92, turn: eat ? 1.1 : 1.4, tilt: 0 };
  } else {
    // Side view, facing right.
    const w = wide, arch = v.body === 'arch', bow = v.body === 'bow', g = v.body === 'walk' ? (v.gait / 8) * Math.PI * 2 : -1, bob = g >= 0 ? Math.abs(Math.sin(g)) * 0.7 : up * 0.4;
    const hipY = -13.6 - bob - (arch ? 1 : 0), shoY = bow ? -6.4 : -13.6 - bob, belly = 5.4 + (w - 1) * 7;
    const foot = (ph: number): [number, number] => (g < 0 ? [0, 0] : [Math.cos(g + ph) * 4, Math.max(0, -Math.sin(g + ph)) * 2.6]);
    const leg = (x: number, y: number, ph: number, front: boolean, far: boolean) => {
      const [dx, lift] = foot(ph), fx = (arch ? (front ? -3 : 3) : 0) + dx, grp = (front ? 12 : 10) + (far ? 1 : 0), z = far ? -7 : 5, dim = far ? 1.2 : 0, X = x + (far ? 2.4 : 0);
      if (bow && front) { T('leg', grp, z, [[X - 1, -5, 3 * legK], [X + 6, -2.4, 2.4], [X + 11, -1.9, 2]], { dim }); B('paw', grp, X + 12.4, -1.7, z + 1.4, 2.8, 1.8, { dim }); return; }
      T('leg', grp, z, [[X, y + 2, (front ? 3.2 : 4) * legK], [X + fx * 0.35 + (front ? 0.4 : -1.4), y * 0.45 - lift * 0.4, 2.5 * legK], [X + fx, -2 - lift, 2.05]], { dim }); B('paw', grp, X + fx + 0.9, -1.75 - lift, z + 1.4, 2.8, 1.8, { dim });
    };
    leg(-11.5, hipY, Math.PI, false, true); leg(5.6, shoY, 0, true, true);
    if (arch) T('tail', 1, -5, [[-14, -14, 2.4 * thick], [-18, -18, 2.2 * thick], [-16.6 + sw, -25, 2 * thick], [-20 + sw * 2, -30, 1.4 * thick]], { fur: tuft });
    else if (bow) T('tail', 1, -5, [[-14, -15, 2.4 * thick], [-18.6, -19, 2.2 * thick], [-19 + sw, -26, 2 * thick], [-15 + sw * 2.4, -31, 1.4 * thick]], { fur: tuft });
    else T('tail', 1, -5, [[-14, -15, 2.4 * thick], [-19.4, -15.4 - bob, 2.2 * thick], [-21.6 + sw * 0.6, -21, 2.1 * thick], [-19.8 + sw * 2, -26.6, 1.9 * thick], [-21.4 + sw * 3.4, -30, 1.4 * thick]], { fur: tuft });
    if (arch) { B('body', 2, -9, -13.8, 0, 7, 6.8 * w, { fur }); B('body', 2, -3, -18.6, 0, 9, 6 * w, { fur }); B('body', 2, 3.6, -14.4, 0, 6.6, 6.8 * w, { fur }); }
    else if (bow) { B('body', 2, -10.6, -13, 0, 6.8, 6.8 * w, { fur }); B('body', 2, -3.4, -10.4, 0, 11, 5.4 * w, { fur, rot: 0.44 }); B('body', 2, 5, -6.8, 0, 6.6, 5.4 * w, { fur }); }
    else { B('body', 2, -3, -14 - bob + (w - 1) * 3, 0, 14, belly, { rz: 6, fur }); B('body', 2, -10.4, -13.4 - bob, 0, 6.8, 6.5 * wf, { fur }); B('body', 2, 5.6, -14 - bob, 0, 6.6, 6.7 * wf, { fur }); }
    if (!arch) B('chest', 2, bow ? 9 : 9.6, shoY - (bow ? 0 : 0.6), 1, 4, 5.4 * wf, { fur: fur * 1.2 });
    leg(-11.5, hipY, 0, false, false); leg(4.6, shoY, Math.PI, true, false);
    const hx = bow ? 14 : arch ? 11 : 12.4, hy = bow ? -12.6 : arch ? -19 : -22.4 - bob;
    head = v.sniff ? { x: 15, y: -11.6 + (v.gait & 1), z: 9, r: c.head * 0.92, turn: 1.4, tilt: 0.16 } : { x: hx, y: hy, z: 9, r: c.head * 0.92, turn: v.back ? -1.4 : 1.4, tilt: arch ? 0.12 : bow ? -0.08 : 0 };
  }

  // ---------- collar ----------
  if (c.collar) {
    const front = v.body === 'sit' || v.body === 'loaf', low = v.sniff || v.body === 'nap' || v.body === 'belly' || v.body === 'crouch' || v.body === 'eat', cheeky = c.face === 'round' || c.face === 'flat', { x, y } = head, back = x - 11.4 - (cheeky ? 1.6 : 0) - c.fluff * 0.3;
    // Under the chin from the front, on a slant with his head up, and behind the cheek with it down.
    if (!neck.length) neck = front ? [[-6.4, -17, 1.2], [0, -14.4 - up * 0.7, 1.4], [6.4, -17, 1.2]]
      : low ? [[back + 1.4, y - 4.4, 1.3], [back, y, 1.5], [back + 1, y + 4.4, 1.4]]
        : [[x - 8, y + 5, 1.2], [x - 4, y + 8.4, 1.4], [x + 1.6, y + 9.2, 1.2]];
    const [bx, by] = front ? neck[1] : low ? [neck[2][0] - 0.8, neck[2][1] - 0.8] : [neck[2][0] - 1.6, neck[2][1]];
    T('collar', 30, 10.4, neck);
    B('bell', 31, bx, by + 2.4, 11.6, 2, 2);
  }

  // ---------- head ----------
  const hx = head.x * S, hy = head.y * S, R = S * head.r, F = c.face, dir = head.turn;
  const hw = (F === 'round' || F === 'flat' ? 10.6 : F === 'wedge' || F === 'wrinkle' ? 9.2 : 10) * (1 + (wide - 1) * 0.35), hh = F === 'wedge' ? 8 : F === 'flat' ? 7.9 : 8.2;
  solids.push(ball('head', 20, hx, hy, head.z * S, hw * R, hh * R, { rz: 8 * S, fur: fur * 0.35 }));
  const cheek = F === 'round' ? 5.4 : F === 'flat' ? 5.8 : F === 'wedge' || F === 'wrinkle' ? 3.8 : 4.6;
  for (const e of [-1, 1]) solids.push(ball('head', 20, hx + e * (hw - cheek + (F === 'wedge' ? -0.8 : 0.5)) * R, hy + 2.7 * R, head.z * S + 1.4, cheek * R, (cheek - 0.7) * R, { fur: fur * 1.6 }));
  const fx = hx + dir * 1.5 * R, my = hy + (F === 'flat' ? 3 : F === 'wedge' ? 4.6 : 4) * R, mw = F === 'wedge' ? 2.1 : 2.5;
  for (const e of [-1, 1]) solids.push(ball('muzzle', 20, fx + e * mw * 0.72 * R, my, head.z * S + 5.6 * S, mw * R, 2.05 * R));
  // A slab per ear: a triangle with a curved outer edge.
  const ES = { pointed: [9.4, 7, 1.7], big: [10.6, 9.4, 3.6], small: [8, 4.8, 1.2], round: [7.6, 5, 0.6], folded: [7, 2.4, 0.6], tufted: [9.2, 7.8, 1.6] }[c.ears];
  const ears = [-1, 1].map((e) => {
    const flick = v.ear && e === (dir < 0 ? -1 : 1) ? 1 : 0, bx = hx + (e * (c.ears === 'big' ? 5.8 : c.ears === 'folded' ? 5.4 : 5.2) * (hw / 10) + dir * -0.5) * R, by = hy - (c.ears === 'folded' ? 5.6 : 4.9) * R;
    return { e, bx, by, w: (ES[0] / 2) * R, h: (ES[1] + 1.6) * R * (flick ? 0.86 : 1), lean: (e * ES[2] + (flick ? e * 2 : 0)) * R };
  });
  const earAt = (x: number, y: number) => {
    for (const E of ears) {
      const t = (E.by + 1.6 * R - y) / (E.h + 1.6 * R); if (t < 0 || t > 1) continue;
      const mid = E.bx + E.lean * t, half = E.w * (c.ears === 'round' || c.ears === 'folded' ? Math.sqrt(1 - t * t) : Math.pow(1 - t, 0.92)), q = (x - mid) / Math.max(0.6, half);
      if (Math.abs(q) <= 1) return { E, t, q };
    }
    return null;
  };

  // ---------- colors ----------
  const rgb = raster(W, H), depth = new Float32Array(W * H).fill(-99), grp = new Uint8Array(W * H), pts = c.pattern;
  const bodySeed = 7;
  const paint = (part: PartId, x: number, y: number, u: number, q: number): number => {
    // (x, y) from the middle of the paws, in unscaled pixels, so markings keep their place at every size.
    if (part === 'collar') return 0xd42c3c;
    if (part === 'bell') return Math.abs(q - 0.25) < 0.2 && Math.abs(u) < 0.75 ? 0x7a4a14 : 0xf4c030;
    const X = x / S, Y = y / S; let col = c.coat;
    const headX = (x - hx) / (hw * R), headY = (y - hy) / (hh * R), face = part === 'head' || part === 'muzzle', side = Math.abs(headX - dir * 0.12);
    const pale = part === 'muzzle' ? 1 : part === 'chest' ? smooth(0.95, 0.55, Math.hypot(u, q * 0.8)) : part === 'paw' ? 1 : face ? smooth(0.3, 0.55, headY - side * 0.35) * 0.9 : 0;
    const lightCol = part === 'paw' ? c.paw : c.soft;
    if (pts === 'solid') col = mix(col, lightCol, Math.round(pale * 3) / 3 * (c.bald ? 0.3 : 0.5));
    else if (pts === 'bib') {
      const blaze = face && Math.abs(headX - dir * 0.13) < 0.1 + Math.max(0, headY + 0.1) * 0.55 && headY > -0.55;
      if (part === 'muzzle' || part === 'paw' || blaze || (part === 'chest' && Math.hypot(u, q * 0.72) < 0.9) || (part === 'leg' && u > 0.72) || (part === 'tail' && u > 0.86)) col = mix(c.mark, 0xffffff, luma(c.mark) > 0.6 ? 0.35 : 0);
    } else if (pts === 'point') {
      const f = face ? smooth(0.86, 0.3, Math.hypot(headX - dir * 0.14, (headY - 0.24) * 0.95)) : part === 'tail' ? smooth(0, 0.35, u) : part === 'leg' ? smooth(0.25, 0.8, u) : part === 'paw' ? 1 : 0;
      col = mix(mix(col, lightCol, part === 'paw' || face ? 0 : pale * 0.5), c.mark, Math.round(f * 4) / 4 * 0.94);
    } else {
      col = mix(col, lightCol, Math.round(pale * 3) / 3);
      if (pts === 'stripes') {
        let on = false;
        if (part === 'head') {
          const a = headX - dir * 0.1; on = (headY < -0.3 && Math.abs(Math.abs(a) - 0.2 - (headY + 1) * 0.06) < 0.075) || (headY < -0.42 && Math.abs(a) < 0.06) || (side > 0.62 && headY > -0.25 && headY < 0.62 && Math.sin(headY * 13 - side * 3 + 1) > 0.35);
        } else if (part === 'tail') on = Math.sin(u * 24) > 0.1 || u > 0.9;
        else if (part === 'leg') on = Math.sin(u * 13 + 1) > 0.45 && u < 0.86;
        else if (part === 'body') on = v.body === 'sit' || v.body === 'loaf' ? Math.sin(Y * 1.02 + Math.abs(X) * 0.42) > 0.28 && Math.abs(X) > 3.4 * wide : Math.sin(X * 0.98 + Math.sin(Y * 0.42) * 0.9) > 0.3 && q < 0.5;
        if (on) col = mix(c.mark, col, 0.1);
      } else if (pts === 'spots') {
        if (!(part === 'muzzle' || part === 'paw' || pale > 0.6)) {
          const px = part === 'tail' || part === 'leg' ? u * 22 : X, py = part === 'tail' || part === 'leg' ? q * 2 : Y, ix = Math.floor(px / 3.6 + (Math.floor(py / 3.4) & 1) * 0.5), iy = Math.floor(py / 3.4);
          const dx = (px / 3.6 + (iy & 1) * 0.5 - ix - 0.5) * 3.6 + (hash(ix, iy, 3) - 0.5), dy = (py / 3.4 - iy - 0.5) * 3.4 + (hash(ix, iy, 4) - 0.5);
          if (Math.hypot(dx, dy) < (face ? 0.8 : 1.35) && hash(ix, iy, 6) < 0.85 && !(face && headY > 0)) col = c.mark;
        }
      } else if (pts === 'patches') {
        if (part === 'head') { const n = (noise(headX * 3 + 5, headY * 3, 2) - 0.5) * 0.4; if (headX + n > 0.16 && headY < 0.36 + n) col = c.mark; else if (headX - n < -0.42 && headY < 0.1 - n) col = c.mark2; }
        else if (part === 'tail') col = u < 0.4 ? c.mark : u < 0.72 ? c.mark2 : col;
        else if (part === 'body' || (part === 'leg' && u < 0.4)) { const n = noise(X * 0.15 + 3, Y * 0.17 + 9, bodySeed); if (n > 0.6) col = c.mark; else if (n < 0.37) col = c.mark2; }
      }
    }
    return col;
  };

  // ---------- pixels ----------
  const LX = -0.46, LY = -0.62, LZ = 0.64;
  const furry = c.bald ? 0.14 : 0.55 + c.fluff * 0.16;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i + 0.5 - CX, y = j + 0.5 - FLOOR; let top = -99, won: Solid | null = null, nx = 0, ny = 0, nz = 1, u = 0, q = 0, sx = 0, sy = 0, sz = 0;
    if (y > 0) continue;
    for (const s of solids) {
      const b = s.box; if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      const z = s.at(x, y); if (z === null) continue;
      if (z > top - 2.2 && won && won.group === s.group) { const k = smooth(-2.2, 2.2, z - top); sx = nx * (1 - k) + hit.nx * k; sy = ny * (1 - k) + hit.ny * k; sz = nz * (1 - k) + hit.nz * k; if (z > top) { top = z; won = s; u = hit.u; q = hit.v; } nx = sx; ny = sy; nz = sz; continue; }
      if (z > top) { top = z; won = s; nx = hit.nx; ny = hit.ny; nz = hit.nz; u = hit.u; q = hit.v; }
    }
    const ear = !won || won.group !== 20 || y < hy - hh * 0.62 * R ? earAt(x, y) : null;
    if (ear && (!won || top < head.z * S + 4.4 * S || c.ears === 'folded')) {
      const { E, t, q: a } = ear, inner = c.ears !== 'folded' && Math.abs(a - E.e * 0.06) < 0.58 && t > 0.16 && t < 0.78, tip = c.pattern === 'point' ? c.mark : c.pattern === 'patches' ? (E.e > 0 ? c.mark : c.mark2) : c.pattern === 'stripes' && t > 0.72 ? c.mark : c.coat;
      const tufty = inner && !c.bald && a * E.e < -0.12 && t < 0.62;
      let st = (-a * 0.8 + (t - 0.4) * 0.8) * 1.1; if (inner) st = tufty ? 1 : -0.4 - (t < 0.4 ? 0.6 : 0);
      if (c.ears === 'folded') st = t < 0.2 && Math.abs(a) < 0.75 ? -1.4 : 0.8 - a * 0.5;
      dot(rgb, i, j, tone(inner ? (tufty ? c.soft : c.skin) : tip, clamp(Math.round(st), -2, 2))); depth[j * W + i] = head.z * S; grp[j * W + i] = 21; continue;
    }
    if (!won) continue;
    const m = Math.hypot(nx, ny, nz) || 1; let l = (nx * LX + ny * LY + nz * LZ) / m;
    // Fur strokes run down the body, out along the cheeks and along the tail.
    const headPart = won.group === 20, fa = headPart ? Math.atan2(y - hy, x - hx) : v.body === 'sit' ? Math.PI / 2 + x * 0.03 : 0.35, ca = Math.cos(fa), sa = Math.sin(fa);
    const n = noise((x * ca + y * sa) * 0.3 + 40, (-x * sa + y * ca) * 0.95 + 40, won.group) - 0.5;
    l = (l - 0.5) * 3.3 + n * furry * (won.group >= 30 ? 0 : won.part === 'muzzle' || won.part === 'paw' ? 0.3 : 1.5) - (won.dim ?? 0);
    if (won.part === 'paw') { l += 0.3; if (y > -2.6 * S && (Math.abs(u) > 0.18 && Math.abs(u) < 0.42)) l -= 1; } // toes
    if (headPart) l = Math.max(-1, l + (y < hy ? 0.25 : won.part === 'muzzle' ? 0.75 : 0.5));
    if (!headPart && won.group < 30 && y < -2 && y > hy && Math.abs(x - hx) < hw * R * 0.9 && y < hy + (hh + 3) * R && won.part !== 'tail') l -= 1.1; // the head's own shadow
    if (c.bald) {
      const wr = headPart ? y < hy - 1.5 * R && Math.abs(Math.sin((y - hy) * 1.5 + Math.abs(x - fx) * 0.32)) < 0.32 && Math.abs(x - fx) < 6 * R : won.part === 'body' || won.part === 'chest' ? Math.sin(y * 0.8 + Math.abs(x) * 0.6) > 0.9 : false; if (wr) l -= 0.9;
    }
    let col = tone(paint(won.part, x, y, u, q), clamp(Math.round(l), -2, 2));
    dot(rgb, i, j, col); depth[j * W + i] = top; grp[j * W + i] = won.group;
  }
  const lit = v.body === 'sit' || v.body === 'nap' || v.body === 'loaf' || v.body === 'belly' ? -1 : 1; // side poses are drawn facing the light
  const src = rgb.data.slice(), on = (i: number, j: number) => i >= 0 && j >= 0 && i < W && j < H && src[(j * W + i) * 4 + 3] > 0, colAt = (k: number) => (src[k * 4] << 16) | (src[k * 4 + 1] << 8) | src[k * 4 + 2];
  for (let j = 1; j < H; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i;
    if (on(i, j)) {
      // Creases: the farther side of a step between two parts goes dark.
      let step = 0; for (const n of [k - 1, k + 1, k - W, k + W]) if (n < W * H && src[n * 4 + 3] && grp[n] !== grp[k]) step = Math.max(step, depth[n] - depth[k]);
      if (c.rim && !on(i + lit, j) && j < FLOOR - 3) dot(rgb, i, j, c.rim, 0.7);
      else if (step > 1.1 && !(grp[k] === 21)) dot(rgb, i, j, ink(colAt(k)), step > 2.6 ? 0.72 : 0.42);
    } else {
      let best = -1; for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (on(i + dx, j + dy)) { best = (j + dy) * W + i + dx; break; }
      if (best >= 0 && j <= FLOOR) dot(rgb, i, j, mix(ink(c.coat), ink(colAt(best)), 0.4));
    }
  }

  // ---------- face ----------
  const P = (x: number, y: number, col: number, a = 1) => y < 1 && dot(rgb, x + CX, y + FLOOR, col, a);
  const dark = mix(ink(c.coat), 0x120c1a, 0.5), ex = Math.round(fx), ey = Math.round(hy + (F === 'flat' ? 0.2 : F === 'wedge' ? 0.6 : 0.3) * R), small = R < 0.8, gap = small ? 1 : F === 'wedge' || F === 'wrinkle' ? 1 : 2, ew = small ? 5 : 6, closed = luma(c.coat) < 0.26 ? mix(c.coat, 0xffffff, 0.5) : dark;
  if (c.ears === 'tufted') for (const E of ears) for (let k = 0; k < 3; k++) P(Math.floor(E.bx + E.lean * 0.94) + (k > 1 ? E.e : 0), Math.ceil(E.by - E.h) - k, dark);
  const eye = (left: number, e: number) => {
    const near = v.look || (dir > 0.5 ? 1 : dir < -0.5 ? -1 : 0), y0 = ey - 3, w = ew;
    const row = (at: number, x0: number, x1: number, col: number, a = 1) => { for (let i = x0; i < x1; i++) P(left + i, at, col, a); };
    if (v.eyes === 'shut') { row(y0 + 3, 1, w - 1, closed); P(left, y0 + 2, closed); P(left + w - 1, y0 + 2, closed); return; }
    if (v.eyes === 'happy') { row(y0 + 1, 1, w - 1, closed); for (const i of [0, w - 1]) { P(left + i, y0 + 2, closed); P(left + i, y0 + 3, closed, 0.6); } return; }
    const top = v.eyes === 'half' ? 2 : 0, bottom = 4, wideEye = v.eyes === 'wide', in0 = 1, in1 = w - 1, pw = small ? 1 : 2;
    const p0 = clamp(Math.round((w - pw) / 2 + near * 0.9), in0, in1 - pw);
    row(y0 + top, 1, w - 1, dark);
    for (let r = top + 1; r <= bottom; r++) {
      if (r < bottom || wideEye) { P(left, y0 + r, dark); P(left + w - 1, y0 + r, dark); }
      for (let i = in0; i < in1; i++) {
        const pupil = i >= p0 && i < p0 + pw && r < bottom && (!wideEye || r > top + 1);
        P(left + i, y0 + r, pupil ? 0x120c1a : r === top + 1 ? mix(c.iris, 0x2a1a10, 0.35) : r === bottom ? mix(c.iris, 0xffffff, 0.4) : c.iris);
      }
    }
    // The outer corner sweeps up, and the light catches both eyes on the same side.
    P(e < 0 ? left : left + w - 1, y0 + top, dark, 0.85);
    if (v.eyes !== 'half') { P(left + Math.max(in0, p0 - (near > 0 ? 1 : 0)), y0 + 1, 0xffffff); if (!small) P(left + p0 + 1, y0 + 3, 0xffffff, 0.35); }
  };
  // Lids that move (a blink, sleep, a pet, a startle) wipe the expression off the whole face.
  const mood = v.eyes === 'open' && c.expression && c.expression !== 'normal' ? MOODS[c.expression] : null;
  const moodEye = (m: Mood, e: number) => {
    const w = m.eye[0].length, y0 = ey - 3 - m.eyeTop, near = v.look || (dir > 0.5 ? 1 : dir < -0.5 ? -1 : 0), at = (i: number) => ex + e * (gap + i);
    const cols: Record<string, number> = { x: dark, f: tone(colAt((y0 + FLOOR) * W + at(2) + CX), -1), I: mix(c.iris, 0x2a1a10, 0.35), i: c.iris, l: mix(c.iris, 0xffffff, 0.4) };
    m.eye.forEach((row, j) => { for (let i = 0; i < w; i++) if (row[i] !== '.') P(at(i), y0 + j, cols[row[i]]); });
    const [pi, pj, pw, ph] = m.pupil, left = Math.min(at(pi), at(pi + pw - 1)) + near;
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) { const k = (left + i - ex) * e - gap; if ('Iil'.includes(m.eye[pj + j][k] ?? '.')) P(left + i, y0 + pj + j, 0x120c1a); }
    P(left, y0 + pj, 0xffffff);
    if (pw > 2) { P(left + 1, y0 + pj, 0xffffff); P(left, y0 + pj + 1, 0xffffff); P(left + pw - 1, y0 + pj + ph - 1, 0xffffff, 0.8); }
  };
  if (mood) { moodEye(mood, -1); moodEye(mood, 1); } else { eye(ex - gap - ew + 1, -1); eye(ex + gap, 1); }
  const ny = Math.round(my - (F === 'flat' ? 2.2 : 1.4) * R), nose = F === 'flat' ? mix(c.skin, 0x3a1c28, 0.35) : c.pattern === 'point' || luma(c.coat) < 0.26 ? mix(c.skin, 0x3a2030, 0.3) : mix(c.skin, 0xe06a78, 0.35), nx0 = ex;
  P(nx0 - 1, ny, nose); P(nx0, ny, mix(nose, 0xffffff, 0.35)); P(nx0 + 1 - (small ? 1 : 0), ny, nose); P(nx0, ny + 1, mix(nose, 0x3a1020, 0.35));
  if (v.mouth) { for (let r = 0; r < 3; r++) for (let i = -1; i <= 1; i++) P(nx0 + i, ny + 2 + r, r === 2 ? 0xe0707c : 0x4a1424); P(nx0 - 1, ny + 2, 0xffffff); P(nx0 + 1, ny + 2, 0xffffff); P(nx0 - 2, ny + 2, dark); P(nx0 + 2, ny + 2, dark); }
  else if (mood) {
    const under = colAt((ny + 3 + FLOOR) * W + nx0 + CX), cols: Record<string, number> = { x: luma(under) < 0.3 ? mix(under, 0xffffff, 0.5) : dark, m: 0x4a1424, t: 0xe0707c, w: 0xffffff };
    mood.mouth.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') P(nx0 + i - (row.length >> 1), ny + 2 + j, cols[row[i]]); });
  } else { P(nx0, ny + 2, dark, 0.8); P(nx0 - 1, ny + 3, dark, 0.75); P(nx0 + 1, ny + 3, dark, 0.75); if (!small) { P(nx0 - 2, ny + 2, dark, 0.45); P(nx0 + 2, ny + 2, dark, 0.45); } }
  if (v.blush) for (const e of [-1, 1]) for (let k = 0; k < 3; k++) P(ex + e * (small ? 5 : 6) + k - 1, ey + 3, 0xff7a92, 0.62);
  if (!c.bald) for (const e of [-1, 1]) { const x0 = Math.round(hx + e * (hw - 0.6) * R), wy = Math.round(my); for (let k = -2; k < 4; k++) { P(x0 + e * k, wy - 1 - (k > 1 ? 1 : 0), 0xfffaf0, k < 0 ? 0.45 : 0.7); P(x0 + e * k, wy + 1 + (k > 1 ? 1 : 0), 0xfffaf0, k < 0 ? 0.4 : 0.6); } }

  // ---------- straw hat ----------
  if (c.hat) {
    const bx = hx - dir * 0.5 * R, by = hy - 5 * R, rx = (hw + 2.6) * R, ry = 2.3 * R, cw = hw * 0.62 * R, ch = 6 * R, tip = dir * 0.05 + head.tilt * 0.5;
    const top = Math.floor(by - ch - 2), low = Math.ceil(by + ry + 2), band = (x: number, y: number) => y - by + (x - bx) * -tip;
    const straw = (x: number, y: number): number | null => {
      const u = (x - bx) / rx, v0 = band(x, y), v = v0 / ry, cu = (x - bx) / cw;
      const crown = Math.abs(cu) <= 1 && v0 <= 0.4 * R && v0 >= -ch * Math.sqrt(1 - Math.pow(Math.abs(cu), 3));
      if (crown) {
        if (v0 > -1.9 * R) return cu < -0.35 ? 0xe4584a : 0xc83c3a;
        return tone(0xecc678, clamp(Math.round(0.9 - cu * 1.3 - ((Math.floor(y) + Math.floor(x)) & 1) * 0.7), -2, 2));
      }
      if (u * u + v * v > 1) return null;
      return tone(0xecc678, clamp(Math.round(0.6 - u * 0.9 - v * 0.9 - (Math.floor(Math.hypot(u, v) * 6) & 1) * 0.6), -2, 2));
    };
    const edge = 0x5c3a1e;
    for (let y = top; y <= low; y++) for (let x = Math.floor(bx - rx - 2); x <= bx + rx + 2; x++) {
      const col = straw(x, y);
      if (col !== null) P(x, y, col);
      else if ([[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => straw(x + dx, y + dy) !== null)) P(x, y, edge);
    }
  }

  // Trim to what was drawn.
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (rgb.data[(j * W + i) * 4 + 3]) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
  const out = raster(x1 - x0 + 1, y1 - y0 + 1); for (let j = 0; j < out.h; j++) out.data.set(rgb.data.subarray(((j + y0) * W + x0) * 4, ((j + y0) * W + x1 + 1) * 4), j * out.w * 4);
  return { px: out, ox: x0 - CX, oy: y0 - FLOOR };
}
