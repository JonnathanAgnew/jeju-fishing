// What the chef handles: the fillet and its cuts, the knife, and the plates as they're built. Everything is painted at one
// texture pixel per world px and in its final colours, since the Canvas renderer ignores tints.
import Phaser from 'phaser';
import { speciesById, type FishTier } from '../../config/fishData';
import { FILLET, FINISH_COLORS, SLICE, STYLE_PARTS, SUSHI, type Cut, type Finish, type SushiPart, type SushiStyle } from '../../config/sushiData';
import { guideLines, slashX, type Slice, type Slash } from '../../systems/SushiCounter';
import { bayer, lerpRGB, rgb } from '../art';
import { Px, clamp01, hash } from '../hallabong/px';
import { asHud } from '../hud';
import { BOARD, PLATE } from './layout';

export const mix = (a: number, b: number, t: number): number => { const c = lerpRGB(rgb(a), rgb(b), clamp01(t)); return (c[0] << 16) | (c[1] << 8) | c[2]; };

/** Crushed ice: chips of uneven size, each lit along its upper left. `x, y` may be any whole numbers. */
export function iceAt(x: number, y: number): number {
  const near = (px: number, py: number): { id: number; d: number; dx: number; dy: number } => {
    let best = { id: 0, d: Infinity, dx: 0, dy: 0 };
    const gx = Math.floor(px / 5), gy = Math.floor(py / 4);
    for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
      const dx = px - (i + 0.15 + hash(i, j + 50) * 0.7) * 5, dy = py - (j + 0.15 + hash(j + 50, i) * 0.7) * 4, d = dx * dx + dy * dy * 1.5;
      if (d < best.d) best = { id: hash(i + 7, j + 3), d, dx, dy };
    }
    return best;
  };
  const chip = near(x, y);
  if (near(x + 1, y).id !== chip.id || near(x, y + 1).id !== chip.id) return 0x92bcd8;
  if (near(x - 1, y).id !== chip.id || near(x, y - 1).id !== chip.id) return 0xffffff;
  return chip.id > 0.66 ? 0xe4f4fc : chip.id > 0.3 ? 0xcfe8f6 : 0xb4d6ec;
}

const INK = 0x2a1c22;
const RICE = { lit: 0xfffdf4, mid: 0xf2ead8, low: 0xd2c4b2 };
const NORI = { lit: 0x4c6650, mid: 0x26382e, low: 0x141e1a };
const SHISO = { lit: 0x8cc45a, mid: 0x4f9440, low: 0x2c6234 };
const WASABI = { lit: 0xc4e07a, mid: 0x93bc4c, low: 0x5f8a34 };

// ---------- fish colours ----------

interface Flesh {
  lit: number; mid: number; low: number;
  /** The fat lines between the muscle. */
  grain: number;
  /** Skin side: the band along the near edge of the fillet and the rim of each slice. */
  edge: number;
  /** Chevrons for fatty fish, long fine lines for lean ones. */
  pattern: 'chevron' | 'fine';
}
const flesh = (lit: number, mid: number, low: number, grain: number, edge: number, pattern: Flesh['pattern'] = 'fine'): Flesh => ({ lit, mid, low, grain, edge, pattern });
const FLESH: Record<string, Flesh> = {
  'flying-fish': flesh(0xf8eee8, 0xe8d6d4, 0xbfa6b0, 0xfffaf6, 0x5a86b4),
  'red-tilefish': flesh(0xfff0e6, 0xf6d6c8, 0xd2a096, 0xfffaf2, 0xe2584e),
  'spanish-mackerel': flesh(0xf6d8d0, 0xe4b4ae, 0xb27e84, 0xfdeee6, 0x7088a4),
  'black-rockfish': flesh(0xfaf4ea, 0xe6dcd2, 0xb6a8a8, 0xffffff, 0x4a4654),
  'sea-bream': flesh(0xfff4ee, 0xf8dcd6, 0xd8a4a6, 0xffffff, 0xf0708a),
  yellowtail: flesh(0xfcd6c2, 0xf2b09c, 0xc47468, 0xfff0e2, 0xb03a44, 'chevron'),
  'giant-hairtail': flesh(0xf8f6f4, 0xe0dee2, 0xaaaab8, 0xffffff, 0xa4b4cc),
  amberjack: flesh(0xffb68c, 0xf68a60, 0xc45640, 0xffe2c4, 0xd8a03c, 'chevron'),
  grouper: flesh(0xfdf2de, 0xeedcc0, 0xbea084, 0xffffff, 0x9a6a44),
  'bluefin-tuna': flesh(0xd84a50, 0xb42a3a, 0x761428, 0xe88080, 0x3a2438),
  swordfish: flesh(0xfce4d2, 0xf0c4ae, 0xc48c7e, 0xfff6ea, 0x9c3a3a),
  hammerhead: flesh(0xf0dcd8, 0xd8bcbc, 0xa08490, 0xfdf2ee, 0x76808c),
  'goliath-grouper': flesh(0xfff0c8, 0xf4d89a, 0xc49a5e, 0xfffbe6, 0x9a6a2c),
  'giant-bluefin': flesh(0xffb0aa, 0xf28088, 0xbc4a5c, 0xffe6de, 0x3a2438, 'chevron'),
  'super-swordfish': flesh(0xffa070, 0xf27448, 0xb84430, 0xffd8b4, 0x4a5a86, 'chevron'),
  'tiger-shark': flesh(0xf4d2d0, 0xe0a8ac, 0xa8707e, 0xfdece6, 0x5c6a70),
};
const FLESH_BY_TIER: Record<FishTier, Flesh> = {
  1: FLESH['spanish-mackerel'], 2: FLESH['red-tilefish'], 3: FLESH['sea-bream'], 4: FLESH.amberjack, 5: FLESH['bluefin-tuna'],
};
const fleshOf = (species: string): Flesh => FLESH[species] ?? FLESH_BY_TIER[speciesById(species).tier];

/** Backs, bellies and marks of the little whole fish on a small plate. */
const LITTLE: Record<string, { back: number; belly: number; mark: number; h: number }> = {
  sardine: { back: 0x3e6a94, belly: 0xdce8ee, mark: 0x28405e, h: 3 },
  anchovy: { back: 0x5c8a92, belly: 0xf0f2ea, mark: 0xb8ccd0, h: 2 },
  'jeju-mackerel': { back: 0x2c7a80, belly: 0xe8ecdc, mark: 0x163c4a, h: 3 },
  croaker: { back: 0xd09a3a, belly: 0xfae8a4, mark: 0x94602a, h: 4 },
};

// ---------- the fillet ----------

/** Both textures cover the whole board, so guide lines and quality marks can run past the fish. */
const FILLET_KEY = 'sushi-fillet', GUIDES_KEY = 'sushi-fillet-guides';
const FX = FILLET.x - BOARD.x, FY = FILLET.y - BOARD.y;
const MARK_Y = FY + FILLET.h + 3;
const GUIDE_OVER = 5;
const MARKS = {
  mint: { color: 0x7af0c0, rows: ['....#', '...##', '#.##.', '###..', '.#...'] },
  amber: { color: 0xffc84a, rows: ['..#..', '.###.', '#####', '.###.', '..#..'] },
  rose: { color: 0xff7a94, rows: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'] },
};

/** How far the outline steps in from the top and bottom of FILLET, `x` px from its left: a blunt head end and a slim tail. */
function inset(x: number): number {
  const head = Math.max(0, 6 - x), tail = Math.max(0, x - (FILLET.w - 23)) / 22;
  return Math.round((head * head) / 6 + tail * tail * 9);
}

function paintFillet(p: Px, f: Flesh, cuts: readonly Slice[]): void {
  const { w, h } = FILLET, inside = (x: number, y: number) => x >= 0 && x < w && y >= inset(x) && y < h - inset(x);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x, y)) { p.set(FX + x + 1, FY + y + 3, 0x3a2016, 0.42); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inside(x, y)) continue;
    const i = inset(x), up = y - i, down = h - 1 - i - y, d = (bayer(x, y) - 0.5) * 0.35;
    let c = mix(f.lit, f.mid, y / (h * 0.62) + d);
    if (y > h * 0.62) c = mix(f.mid, f.low, (y / h - 0.62) * 1.5 + d * 0.6);
    // Muscle lines: chevrons that meet on the midline, or long lines that dip toward the tail.
    if (f.pattern === 'chevron') {
      const k = (x + Math.abs(y - 19) * 0.75 + Math.sin(y * 0.5) * 0.8) % 12;
      if (k < 1.1) c = mix(c, f.grain, 0.85); else if (k < 2.2) c = mix(c, f.grain, 0.28);
      if (Math.abs(y - 19) < 1 && hash(x >> 2, 3) > 0.25) c = mix(c, f.low, 0.35);
    } else {
      const k = (y + x * 0.09 + Math.sin(x * 0.045) * 3 + 40) % 7;
      if (k < 1 && hash(x >> 3, Math.floor((y + x * 0.09) / 7)) > 0.24) c = mix(c, f.grain, 0.7);
      else if (k > 3 && k < 4 && hash(x >> 4, y >> 2) > 0.55) c = mix(c, f.low, 0.28);
    }
    // The skin side, with a blush of its colour in the flesh above it.
    if (down < 4) c = down < 3 ? mix(f.edge, 0x000000, down === 0 ? 0.3 : 0) : mix(f.edge, 0xffffff, 0.45);
    else if (down < 9 && bayer(x, y) < (9 - down) / 9) c = mix(c, f.edge, 0.3);
    if (up === 0) c = mix(f.lit, 0xffffff, 0.6);
    if (x < 1 || !inside(x - 1, y)) c = mix(c, 0xffffff, 0.4);
    if (!inside(x + 1, y)) c = mix(c, f.low, 0.6);
    p.set(FX + x, FY + y, c);
  }
  // A wet sheen along the far edge.
  for (let x = 12; x < w - 30; x++) if (hash(x >> 3, 9) > 0.35) p.set(FX + x, FY + 3, 0xffffff, 0.6);
  for (const s of cuts) for (let y = -1; y <= h + 1; y++) {
    const at = Math.round(slashX(s, FILLET.y + y)) - FILLET.x;
    if (!inside(at, Math.max(0, Math.min(h - 1, y))) && !inside(at + 2, y) && !inside(at - 2, y)) continue;
    const X = FX + at;
    for (const k of [-1, 0, 1]) if (k !== 1 || y > 0) p.set(X + k, FY + y, k === -1 ? 0x4a2a1c : 0x2a1612);
    if (y < 0 || y >= h) continue;
    // Each freshly cut face: lit where it turns to the light, shaded where it turns away.
    for (const [k, c, a] of [[-2, f.low, 0.8], [-3, f.low, 0.35], [2, 0xffffff, 0.75], [3, f.lit, 0.6]] as const) if (inside(at + k, y)) p.set(X + k, FY + y, c, a);
  }
}

function paintGuide(p: Px, s: Slash, target: boolean): void {
  const y0 = -GUIDE_OVER, y1 = FILLET.h + GUIDE_OVER;
  for (let y = y0; y < y1; y++) {
    const on = (y - y0) % (target ? 5 : 4) < (target ? 3 : 2);
    if (!on) continue;
    const x = Math.round(slashX(s, FILLET.y + y)) - BOARD.x;
    // A dark side keeps the line readable on white fish and red alike.
    p.set(x + 1, FY + y, 0x3a1c2a, target ? 0.8 : 0.5);
    if (target) p.set(x - 1, FY + y, 0x3a1c2a, 0.8);
    p.set(x, FY + y, target ? 0xfff27a : 0xffffff, target ? 1 : 0.85);
  }
}

function paintMark(p: Px, x: number, score: number): void {
  const m = score >= SLICE.perfect ? MARKS.mint : score >= 0.6 ? MARKS.amber : MARKS.rose;
  const own = new Px(7, 7);
  m.rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') own.set(i + 1, j + 1, m.color); }));
  own.outline(INK);
  stamp(p, own, x - 3, MARK_Y - 1);
}

/** Copy one buffer onto another. */
function stamp(p: Px, src: Px, x: number, y: number): void {
  for (let j = 0; j < src.h; j++) for (let i = 0; i < src.w; i++) {
    const k = (j * src.w + i) * 4, a = src.data[k + 3] / 255;
    if (a > 0) p.set(x + i, y + j, [src.data[k], src.data[k + 1], src.data[k + 2]], a);
  }
}

/** The fillet on the board with its guide lines and finished cuts, in both graphics modes. */
export class FilletView {
  readonly root: Phaser.GameObjects.Container;
  private readonly tex: Phaser.Textures.CanvasTexture;
  private readonly guides: Phaser.Textures.CanvasTexture;
  private shown = '';

  constructor(scene: Phaser.Scene) {
    const { textures } = scene;
    const board = (key: string) => (textures.exists(key) ? textures.get(key) as Phaser.Textures.CanvasTexture : textures.createCanvas(key, BOARD.w, BOARD.h)!);
    this.tex = board(FILLET_KEY); this.guides = board(GUIDES_KEY);
    this.root = scene.add.container(BOARD.x, BOARD.y, [scene.add.image(0, 0, FILLET_KEY).setOrigin(0), asHud(scene.add.image(0, 0, GUIDES_KEY).setOrigin(0))]).setVisible(false);
  }

  /** Null clears the board. `target` is the guide line the knife is nearest to, or -1. */
  set(v: { species: string; cut: Cut; slices: readonly (Slice | null)[]; target: number } | null): void {
    this.root.setVisible(!!v);
    if (!v) return;
    const key = JSON.stringify([v.species, v.cut, v.target, v.slices]);
    if (key === this.shown) return;
    this.shown = key;
    const p = new Px(BOARD.w, BOARD.h), lines = new Px(BOARD.w, BOARD.h), cuts = v.slices.filter((s): s is Slice => !!s);
    paintFillet(p, fleshOf(v.species), cuts);
    guideLines(v.cut).forEach((s, i) => { if (!v.slices[i]) paintGuide(lines, s, i === v.target); });
    for (const s of cuts) paintMark(lines, Math.round(slashX(s, BOARD.y + MARK_Y)) - BOARD.x, s.score);
    for (const [tex, art] of [[this.tex, p], [this.guides, lines]] as const) {
      const ctx = tex.getContext();
      ctx.clearRect(0, 0, BOARD.w, BOARD.h);
      ctx.drawImage(art.canvas(), 0, 0);
      tex.refresh();
    }
  }
}

// ---------- the knife ----------

const BLADE = 50, COLLAR = 5, HANDLE = 32, BLADE_W = 7;
const KNIFE_L = BLADE + COLLAR + HANDLE;
/** The tip's place in the knife's texture; the rest leaves room for it at any lean. */
const TIP = { x: 82, y: 14 };
const KNIFE_TEX = { w: 176, h: 112 };
const MAX_LEAN = 60;

/** Colour of the yanagiba `u` px down from its tip and `v` px across from its cutting edge, or null outside it. */
function knifeAt(u: number, v: number): number | null {
  if (u < 0 || u > KNIFE_L) return null;
  if (u < BLADE) {
    const spine = u < 14 ? BLADE_W * Math.sqrt(u / 14) : BLADE_W, edge = u > BLADE - 2 ? 1 : 0;
    if (v < edge || v > spine) return null;
    if (v > spine - 1) return 0x5e6c80;
    if (v < 1) return 0xffffff;
    if (v < 3.1 + Math.sin(u * 0.55) * 0.6) return 0xe2ecf4;
    return u > 18 && u < 34 && v > 4 && v < 5.2 ? 0xc2d0de : 0x98a8ba;
  }
  if (u < BLADE + COLLAR) return v < 1 || v > BLADE_W - 0.5 ? null : u < BLADE + 1 ? 0xe8c46a : v < 3 ? 0x5a5264 : 0x2e2834;
  const end = u > KNIFE_L - 1.5 ? 1 : 0;
  if (v < 0.4 + end || v > BLADE_W + 0.4 - end) return null;
  if (u > KNIFE_L - 4) return v < 3 ? 0x5a5264 : 0x2e2834;
  const grain = Math.sin(u * 0.35 + v * 1.7) > 0.72;
  return v < 2 ? 0xf2cc8c : v < 5 ? (grain ? 0xc48a4c : 0xdca866) : grain ? 0x8a5630 : 0xa86c3c;
}

/** The knife drawn at a whole degree of lean, so its pixels stay square at every angle. */
function knifeTexture(scene: Phaser.Scene, lean: number): string {
  const key = `sushi-knife${lean}`;
  if (scene.textures.exists(key)) return key;
  const p = new Px(KNIFE_TEX.w, KNIFE_TEX.h), shade = new Px(KNIFE_TEX.w, KNIFE_TEX.h);
  const s = Math.sin((lean * Math.PI) / 180), c = Math.cos((lean * Math.PI) / 180);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const dx = x - TIP.x + 0.01, dy = y - TIP.y, color = knifeAt(-dx * s + dy * c, dx * c + dy * s);
    if (color !== null) p.set(x, y, color);
  }
  p.outline(INK);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.alpha(x, y)) shade.set(x + 4, y + 3, 0x1a0c14, 0.3);
  stamp(shade, p, 0, 0);
  scene.textures.addCanvas(key, shade.canvas());
  return key;
}

/**
 * The knife over the board. It is held from the chef's side: the tip is the far end, the handle points down the screen, and
 * the cutting edge (the left side) lies exactly on the slash.
 */
export class KnifeView {
  readonly root: Phaser.GameObjects.Container;
  private readonly img: Phaser.GameObjects.Image;
  private lean = 0;
  private stroke: Phaser.Tweens.TweenChain | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    this.img = scene.add.image(0, 0, knifeTexture(scene, 0)).setOrigin(TIP.x / KNIFE_TEX.w, TIP.y / KNIFE_TEX.h);
    this.root = asHud(scene.add.container(0, 0, this.img).setVisible(false));
  }

  /** Point the blade along `slash` with its tip at height y. Null puts the knife away. */
  aim(slash: Slash | null, y: number): void {
    this.root.setVisible(!!slash);
    if (!slash) return;
    this.lean = Math.round(Math.max(-MAX_LEAN, Math.min(MAX_LEAN, slash.tilt)));
    this.img.setTexture(knifeTexture(this.scene, this.lean));
    this.root.setPosition(Math.round(slashX(slash, y)), Math.round(y));
  }

  /** The keyboard's straight chop along the slash it's aimed at. */
  chop(): void {
    const s = { d: 0 }, slope = Math.tan((this.lean * Math.PI) / 180);
    this.stroke?.stop();
    const move = () => { this.img.setPosition(Math.round(-s.d * slope), Math.round(s.d)); };
    this.stroke = this.scene.tweens.chain({
      targets: s,
      tweens: [
        { d: -7, duration: 50, ease: 'Quad.easeOut', onUpdate: move },
        { d: 24, duration: 80, ease: 'Quad.easeIn', onUpdate: move },
        { d: 0, duration: 150, ease: 'Quad.easeOut', onUpdate: move, onComplete: move },
      ],
    });
  }
}

// ---------- plates ----------

export interface PlateLook {
  /** Null for a small plate. */
  style: SushiStyle | null;
  /** Parts laid so far (STYLE_PARTS order). */
  parts: number;
  slices: number;
  finish: Finish | null;
  /** The order's fish, one id for sushi or up to three for a small plate. */
  species: readonly string[];
}

/** A plate's texture: PLATE with room above it for the food and under it for the shadow. */
const TEX = { w: PLATE.w + 4, h: PLATE.h + 16 };
const CX = TEX.w / 2, CY = 12 + PLATE.h / 2;

/** A long stoneware plate in dark glaze, its middle at (cx, cy). */
export function paintStoneware(p: Px, cx: number, cy: number, w = PLATE.w, h = PLATE.h): void {
  const at = (x: number, y: number, rx: number, ry: number) => Math.abs(x / rx) ** 3.2 + Math.abs(y / ry) ** 2.6;
  const ry = h / 2 - 2, rx = w / 2;
  for (let y = -h; y <= h; y++) for (let x = -rx - 2; x <= rx + 2; x++) if (at(x + 0.5, y - 3.5, rx + 1, ry) <= 1) p.set(cx + x, cy + y, 0x3a2016, 0.34);
  for (let y = -h; y <= h; y++) for (let x = -rx; x < rx; x++) {
    const X = x + 0.5, Y = y + 0.5;
    if (at(X, Y - 2, rx - 1, ry) <= 1) p.set(cx + x, cy + y, 0x1c1e2a);
    if (at(X, Y, rx, ry) > 1) continue;
    const speck = hash(x + 40, y + 17), well = at(X, Y - 0.5, rx - 4, ry - 2.5);
    let c = well <= 1 ? mix(0x353b4e, 0x4a5268, (Y + ry) / (2 * ry) + (bayer(x + 64, y + 64) - 0.5) * 0.4) : Y < 0 ? 0x5e677e : 0x7d88a0;
    if (well > 1 && at(X, Y, rx - 1, ry - 1) > 1) c = Y < 0 ? 0x8e99b0 : 0xb4a08c;
    if (speck > 0.94) c = mix(c, 0xd8c8b0, 0.4);
    p.set(cx + x, cy + y, c);
  }
}

/** Where each piece sits: one row up to three, then two staggered rows, back row first. */
function places(n: number): { x: number; y: number }[] {
  const gap = 19, row = (k: number, y: number, dx: number) => Array.from({ length: k }, (_, i) => ({ x: Math.round((i - (k - 1) / 2) * gap) + dx, y }));
  if (n <= 3) return row(n, 1, 0);
  const back = Math.ceil(n / 2);
  return [...row(back, -5, -2), ...row(n - back, 4, 2)];
}

/** A block whose middle bulges, lit from the far left. `skip` px are trimmed off each corner. */
function lozenge(p: Px, x0: number, y0: number, w: number, h: number, skip: number, color: (u: number, v: number, x: number, y: number) => number): void {
  for (let y = 0; y < h; y++) {
    const cut = Math.max(0, skip - y, skip - (h - 1 - y));
    for (let x = cut; x < w - cut; x++) p.set(x0 + x, y0 + y, color(x / (w - 1), y / Math.max(1, h - 1), x, y));
  }
}

const riceAt = (v: number, x: number, y: number): number => { const n = hash(x + 3, y + 5); return v > 0.75 ? RICE.low : n > 0.74 ? RICE.low : n > 0.42 || v > 0.5 ? RICE.mid : RICE.lit; };

/** A draped slice of fish, `w` x 6. */
function drape(p: Px, x0: number, y0: number, w: number, f: Flesh): void {
  lozenge(p, x0, y0, w, 6, 1, (_u, _v, x, y) => {
    if (y === 5) return f.edge;
    const line = (x + y * (f.pattern === 'chevron' ? 1 : 2)) % 4 === 0;
    if (y === 0) return mix(f.lit, 0xffffff, 0.45);
    return line ? f.grain : y < 3 ? f.lit : y < 4 ? f.mid : mix(f.mid, f.low, 0.55);
  });
}

function paintNigiri(p: Px, parts: number, n: number, f: Flesh): void {
  for (const { x, y } of places(n)) {
    const X = CX + x, Y = CY + y, own = new Px(20, 16);
    lozenge(own, 3, 6, 14, 7, 2, (_u, v, i, j) => riceAt(v, i + x, j));
    if (parts > 1) { own.rect(8, 5, 4, 3, WASABI.mid); own.rect(8, 5, 3, 1, WASABI.lit); own.rect(9, 8, 3, 1, WASABI.low); }
    if (parts > 2) drape(own, 2, 3, 16, f);
    own.outline(INK);
    p.rect(X - 7, Y + 4, 15, 1, 0x141420, 0.6);
    stamp(p, own, X - 10, Y - 9);
  }
}

/** The flat sheet the roll is built on: nori, then rice short of the far edge, then a line of fish. */
function paintSheet(p: Px, parts: number, f: Flesh): void {
  const own = new Px(TEX.w, TEX.h), w = 42, h = 15, x0 = CX - w / 2, y0 = CY - 8;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const lean = Math.round((h - y) / 5);
    const X = x0 + x + lean, n = hash(x >> 1, y);
    own.set(X, y0 + y, y === h - 1 ? NORI.low : n > 0.82 ? NORI.lit : (x + y) % 9 === 0 ? 0x1a2822 : NORI.mid);
    if (parts > 1 && y > 2 && y < h - 1 && x > 0 && x < w - 1) own.set(X, y0 + y - 1, riceAt(y > h - 3 ? 1 : 0.2, x, y));
    if (parts > 2 && y >= 6 && y < 10) own.set(X, y0 + y - 1, y === 6 ? mix(f.lit, 0xffffff, 0.4) : y === 9 ? f.edge : (x + y) % 5 === 0 ? f.grain : f.mid);
  }
  own.outline(INK);
  p.rect(x0 + 1, y0 + h + 1, w, 1, 0x141420, 0.6);
  stamp(p, own, 0, 0);
}

/** A cut roll standing on end: nori round rice round a square of fish. */
function paintRoll(own: Px, cx: number, cy: number, f: Flesh): void {
  for (let y = -9; y <= 9; y++) for (let x = -8; x <= 8; x++) {
    const top = (x / 7.4) ** 2 + ((y + 3) / 4.6) ** 2, side = Math.abs(x) <= 7 && y > -3 && (x / 7.4) ** 2 + ((y - 2) / 4.6) ** 2 <= 1;
    const wall = side || (Math.abs(x) <= 7 && y > -3 && y <= 2);
    if (top <= 1) {
      const rice = (x / 6) ** 2 + ((y + 3) / 3.5) ** 2 <= 1, core = Math.abs(x) <= 2.5 && Math.abs(y + 3) <= 1.5 && (Math.abs(x) < 2 || y === -3);
      own.set(cx + x, cy + y, core ? (Math.abs(x) === 2 || y > -3 ? mix(f.mid, f.edge, 0.55) : y < -3 ? f.lit : f.mid) : rice ? riceAt(0.1, x + 9, y + 9) : NORI.low);
    } else if (wall) own.set(cx + x, cy + y, x < -4 ? NORI.lit : x < 3 ? NORI.mid : NORI.low);
  }
}

function paintMaki(p: Px, n: number, f: Flesh): void {
  for (const { x, y } of places(n)) {
    const own = new Px(20, 20);
    paintRoll(own, 10, 10, f);
    own.outline(INK);
    p.rect(CX + x - 6, CY + y + 6, 14, 1, 0x141420, 0.6);
    stamp(p, own, CX + x - 10, CY + y - 11);
  }
}

/** A toothed shiso leaf, its stalk at (x, y), pointing up and to one side (`dir`). */
function paintShiso(p: Px, x: number, y: number, dir: 1 | -1): void {
  const own = new Px(20, 16), widths = [1, 2, 4, 4, 6, 5, 7, 6, 7, 5, 4, 2];
  widths.forEach((w, j) => {
    const mid = 10 + Math.round((dir * (12 - j)) / 4);
    for (let k = -Math.floor(w / 2); k <= Math.floor(w / 2); k++) own.set(mid + k, 1 + j, k === 0 ? SHISO.lit : (Math.abs(k) + j) % 3 === 0 ? SHISO.low : k * dir > 0 ? SHISO.mid : mix(SHISO.mid, SHISO.lit, 0.35));
  });
  own.outline(0x1c3a24);
  stamp(p, own, x - 10, y - 13);
}

function paintIce(p: Px): void {
  const own = new Px(TEX.w, TEX.h);
  for (let y = -9; y <= 7; y++) for (let x = -28; x <= 28; x++) {
    const top = -5 - Math.round(2.2 * Math.sin((x + 28) * 0.24) + 1.6 * hash(Math.floor(x / 3) + 40, 2));
    if (y < top || Math.abs(x / 28.5) ** 3 + Math.max(0, y / 7.5) ** 3 > 1) continue;
    own.set(CX + x, CY + y, iceAt(x + 40, y + 12));
  }
  own.outline(0x4a6a8a);
  stamp(p, own, 0, 0);
}

function paintSashimi(p: Px, parts: number, n: number, f: Flesh): void {
  if (parts > 1) { paintShiso(p, CX - 21, CY - 1, -1); paintShiso(p, CX + 22, CY - 1, 1); }
  paintIce(p);
  if (parts < 2) return;
  // Slices lean on each other in a fan, thinner cuts packed closer.
  const step = n > 4 ? 8 : n > 3 ? 11 : 14, w = n > 4 ? 12 : 15;
  for (let i = 0; i < n; i++) {
    const t = i - (n - 1) / 2, own = new Px(24, 18), h = 11;
    for (let y = 0; y < h; y++) {
      const trim = y === 0 || y === h - 1 ? 1 : 0, lean = Math.round((h - y) * 0.45);
      for (let x = trim; x < w - trim; x++) {
        const line = (x + (y >> 1)) % 5 === 3;
        own.set(1 + x + lean, 2 + y, x >= w - 2 ? f.edge : y === 0 || x === trim ? mix(f.lit, 0xffffff, 0.5) : line ? f.grain : y < 5 ? f.lit : y < 9 ? f.mid : mix(f.mid, f.low, 0.45));
      }
    }
    own.outline(INK);
    stamp(p, own, Math.round(CX + t * step - w / 2 - 3), CY - 9 + Math.round((t * t) / (n > 4 ? 4 : 1.5)));
  }
}

/** The finish: soy is brushed on in a stroke, yuzu falls in fat drops, chili oil in small ones. Each leaves some on the plate. */
function paintFinish(p: Px, style: SushiStyle, n: number, finish: Finish): void {
  if (finish === 'Plain') return;
  const c = FINISH_COLORS[finish], lit = mix(c, 0xffffff, 0.65), dark = mix(c, 0x1a0808, 0.5);
  const step = n > 4 ? 8 : n > 3 ? 11 : 14;
  const spots = style === 'Sashimi'
    ? Array.from({ length: n }, (_, i) => { const t = i - (n - 1) / 2; return { x: CX + Math.round(t * step), y: CY - 3 + Math.round((t * t) / (n > 4 ? 4 : 1.5)) }; })
    : places(n).map(({ x, y }) => ({ x: CX + x, y: CY + y - (style === 'Maki' ? 4 : 4) }));
  const reach = style === 'Sashimi' ? 3 : 5;
  for (const { x, y } of spots) {
    if (finish === 'Soy') {
      p.rect(x - reach, y, reach * 2, 2, c, 0.92); p.rect(x - reach + 1, y - 1, reach * 2 - 3, 1, c, 0.92); p.rect(x - reach + 1, y - 1, 3, 1, 0xe8a868);
    } else if (finish === 'Yuzu') {
      for (const [dx, dy] of [[-reach + 1, 0], [reach - 3, 1]]) { p.rect(x + dx - 1, y + dy - 1, 4, 4, dark, 0.55); p.rect(x + dx, y + dy - 1, 3, 3, c); p.set(x + dx, y + dy - 1, 0xffffff); }
    } else {
      for (const [dx, dy] of [[-reach + 1, -1], [0, 1], [reach - 2, 0]]) { p.rect(x + dx - 1, y + dy, 3, 2, dark); p.rect(x + dx, y + dy, 2, 1, c); p.set(x + dx, y + dy - 1, 0xffb070); }
    }
  }
  // A drip on the glaze, where it shows whatever the fish's colour.
  const y = CY + 9;
  p.rect(CX + 14, y, 9, 2, finish === 'Soy' ? 0x200c0a : dark); p.rect(CX + 15, y - 1, 8, 2, c); p.rect(CX + 16, y - 1, 3, 1, lit); p.rect(CX + 25, y - 1, 2, 2, c);
}

/** Head at the right, 22 px long. */
function paintLittleFish(species: string): Px {
  const s = LITTLE[species] ?? LITTLE['jeju-mackerel'], own = new Px(26, 13), cy = 6;
  for (let x = 0; x < 17; x++) {
    const u = x / 16, half = Math.round(s.h * Math.sin(Math.PI * (0.14 + u * 0.72)) ** 0.7);
    for (let y = -half; y <= half; y++) {
      const v = (y + half) / Math.max(1, half * 2);
      let c = v < 0.45 ? s.back : v < 0.65 ? mix(s.back, s.belly, 0.6) : s.belly;
      if (v < 0.5 && x < 12 && (x + y + 20) % 3 === 0) c = s.mark;
      if (y === -half) c = mix(s.back, 0xffffff, 0.35);
      own.set(7 + x, cy + y, c);
    }
  }
  for (let k = 0; k < 4; k++) { own.set(6 - k, cy - Math.min(3, k), s.back); own.set(6 - k, cy + Math.min(3, k), s.back); own.set(6 - k, cy - Math.max(0, k - 1), s.back); own.set(6 - k, cy + Math.max(0, k - 1), s.back); }
  own.rect(19, cy - 1, 1, 3, s.mark);
  own.rect(21, cy - 1, 1, 1, 0x14121a); own.set(20, cy - 1, 0xffffff);
  own.outline(INK);
  return own;
}

function paintSmall(p: Px, species: readonly string[]): void {
  paintShiso(p, CX - 23, CY + 4, -1);
  const spots = [[[-14, -6]], [[-16, -11], [-11, -2]], [[-18, -14], [-8, -8], [-15, -1]]][Math.min(3, species.length) - 1] ?? [];
  spots.forEach(([x, y], i) => stamp(p, paintLittleFish(species[i]), CX + x, CY + y));
  // A wedge of yuzu.
  const own = new Px(12, 9);
  for (let y = 0; y < 6; y++) for (let x = -5 + y; x <= 5 - y; x++) own.set(6 + x, 1 + y, y === 0 ? 0xfff6d0 : Math.abs(x) === 5 - y ? 0xe8a82c : x % 3 === 0 ? 0xfff0a8 : 0xffd84a);
  own.outline(INK);
  stamp(p, own, CX + 15, CY + 1);
}

function paintPlate(v: PlateLook): Px {
  const p = new Px(TEX.w, TEX.h);
  paintStoneware(p, CX, CY);
  if (!v.style) {
    // A sushi order whose style isn't picked yet is still an empty plate.
    if (v.species.every((id) => speciesById(id).tier < SUSHI.minTier)) paintSmall(p, v.species);
    return p;
  }
  if (v.parts <= 0) return p;
  const f = fleshOf(v.species[0] ?? ''), whole = v.parts >= STYLE_PARTS[v.style].length;
  if (v.style === 'Nigiri') paintNigiri(p, v.parts, v.slices, f);
  else if (v.style === 'Sashimi') paintSashimi(p, v.parts, v.slices, f);
  else if (whole) paintMaki(p, v.slices, f);
  else paintSheet(p, v.parts, f);
  if (whole && v.finish) paintFinish(p, v.style, v.slices, v.finish);
  return p;
}

/** One texture per look. They stay in the cache, so a plate in flight keeps its picture after the seat is cleared. */
function plateTexture(scene: Phaser.Scene, v: PlateLook): string {
  const key = `sushi-plate-${v.style ?? 'small'}-${v.parts}-${v.slices}-${v.finish ?? 'none'}-${v.species.join('+')}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, paintPlate(v).canvas());
  return key;
}

/** A guest's plate on the shelf. `x, y` is the plate's middle (layout PLATE). */
export class PlateView {
  readonly root: Phaser.GameObjects.Container;
  private img: Phaser.GameObjects.Image | null = null;

  constructor(private readonly scene: Phaser.Scene, x: number, y: number) { this.root = scene.add.container(x, y).setVisible(false); }

  private picture(key: string): Phaser.GameObjects.Image { return this.scene.add.image(0, 0, key).setOrigin(CX / TEX.w, CY / TEX.h); }

  /** Null hides the plate. */
  set(v: PlateLook | null): void {
    this.root.setVisible(!!v);
    if (!v) return;
    const key = plateTexture(this.scene, v);
    if (this.img) this.img.setTexture(key);
    else { this.img = this.picture(key); this.root.add(this.img); }
  }

  /** A loose copy of the plate as it looks now, for flying to the guest. */
  snapshot(): Phaser.GameObjects.Container {
    const copy = this.scene.add.container(this.root.x, this.root.y).setDepth(this.root.depth);
    if (this.img && this.root.visible) copy.add(this.picture(this.img.texture.key));
    return copy;
  }
}

// ---------- tray icons ----------

/** A tray icon for a part, 20x16 px. `species` colours the fish. */
export function partIcon(part: SushiPart, species: string): HTMLCanvasElement {
  const p = new Px(20, 16), f = fleshOf(species);
  if (part === 'Nori') {
    // Two sheets, the upper one a little askew.
    for (let y = 0; y < 9; y++) for (let x = 0; x < 13; x++) { p.set(5 + x - (y >> 2), 5 + y, NORI.low); }
    for (let y = 0; y < 10; y++) for (let x = 0; x < 13; x++) p.set(4 + x - (y >> 2), 2 + y, y === 0 ? 0x7a9678 : hash(x >> 1, y) > 0.7 ? NORI.lit : NORI.mid);
  } else if (part === 'Rice') {
    lozenge(p, 2, 4, 16, 10, 4, (_u, v, x, y) => riceAt(v, x, y));
    lozenge(p, 5, 2, 9, 4, 2, (_u, _v, x, y) => riceAt(0, x + 5, y));
  } else if (part === 'Wasabi') {
    const w = [2, 4, 5, 6, 8, 9, 10, 12, 12, 10];
    w.forEach((n, y) => { for (let x = 0; x < n; x++) p.set(10 - (n >> 1) + x + (y < 3 ? 1 : 0), 3 + y, x < n * 0.35 ? WASABI.lit : x < n * 0.75 ? ((y + x) % 4 === 0 ? WASABI.lit : WASABI.mid) : WASABI.low); });
  } else if (part === 'Ice') {
    for (const [x, y] of [[2, 7], [11, 8], [6, 1]]) {
      p.rect(x, y, 7, 6, 0xb4daf0); p.rect(x, y, 7, 2, 0xffffff); p.rect(x + 5, y + 2, 2, 4, 0x7cacd0); p.set(x + 1, y + 3, 0xffffff); p.set(x + 2, y + 4, 0xffffff);
      for (let k = 0; k < 7; k++) { p.set(x + k, y + 6, 0x4a6a8a); if (k < 6) p.set(x - 1, y + k, 0x4a6a8a); }
    }
  } else if (part === 'Fish') {
    for (let y = 0; y < 10; y++) {
      const trim = y === 0 || y === 9 ? 1 : 0, lean = (10 - y) >> 1;
      for (let x = trim; x < 13 - trim; x++) p.set(1 + x + lean, 3 + y, x > 10 ? f.edge : y === 0 || x === trim ? mix(f.lit, 0xffffff, 0.5) : (x + (y >> 1)) % 5 === 3 ? f.grain : y < 5 ? f.lit : y < 8 ? f.mid : mix(f.mid, f.low, 0.45));
    }
  } else {
    paintRoll(p, 10, 8, f);
  }
  p.outline(part === 'Ice' ? 0x4a6a8a : INK);
  return p.canvas();
}
