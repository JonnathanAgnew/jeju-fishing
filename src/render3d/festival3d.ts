// The festival kit: lantern strings or bunting, stalls, drums or a bonfire, a crowd, season plants and petals. A set
// places pieces in its own space, then calls finish(), which folds them into a handful of draw calls:
// one mesh each for the woodwork, the glowing parts, the hangers, the halos, the pixel sprites and the petals.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLOTH_COLORS, HAIR_COLORS, HAIRSTYLES, OUTFITS, SKIN_TONES } from '../config/avatarData';
import { SEASON_LOOKS, type Season, type SeasonLook } from '../config/festivalData';
import type { AvatarSettings } from '../state/GameState';
import { FH, FW, renderFrame, type FramePose } from '../ui/avatar/render';
import type { FestivalDress } from '../ui/festival/state';
import { drawBoard } from '../ui/surf/boardArt';
import { type Canvas, type Ctx, glow, hex, makeCanvas, rng } from './art/sprites';
import { pixTex, tex, U } from './kit3d';

type V3 = THREE.Vector3;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const WOOD = 0x8a5a38, DARK = 0x4a3026, CREAM = 0xf4ecd8, FLAME = 0xff9a3a, LAMP = 0xffc070;

// ---------- pixel art ----------
/** One season's plant, rooted at the bottom middle of its 24x24 cell. */
function plant(season: Season, look: SeasonLook, seed: number): Canvas {
  return makeCanvas(24, 24, (c) => {
    const r = rng(seed), px = (x: number, y: number, col: number, w = 1, h = 1) => { c.fillStyle = hex(col); c.fillRect(Math.round(x), Math.round(y), w, h); };
    const shade = (col: number, k: number) => new THREE.Color(col).multiplyScalar(k).getHex(), leaf = look.leaf, deep = shade(leaf, 0.4), petal = look.petal, dim = shade(petal, 0.5);
    if (season === 'canola' || season === 'silvergrass') {
      const tall = season === 'silvergrass';
      for (let i = 0; i < 9; i++) {
        const lean = (i - 4) * (tall ? 1.5 : 1.1) + r() * 2 - 1, h = (tall ? 15 : 11) + r() * 6;
        for (let y = 0; y < h; y++) px(12 + (i - 4) * 0.7 + lean * (y / h) ** 2, 23 - y, y < 5 ? deep : leaf);
        const x = 12 + (i - 4) * 0.7 + lean, y = 23 - h;
        if (tall) for (let k = 0; k < 10; k++) { px(x - 1 + Math.sign(lean) * k * 0.4, y + k - 2, k < 8 ? petal : dim, k > 0 && k < 7 ? 3 : 2); if (k % 3 === 2) px(x + Math.sign(lean) * k * 0.4, y + k - 2, dim); }
        else { px(x - 1, y, dim, 4, 4); px(x - 1, y - 1, petal, 3, 3); px(x + 1, y + 1, petal, 2, 2); px(x, y - 1, 0xfff6b0); }
      }
      return;
    }
    // A round bush: hydrangea heads in summer, single camellias in winter.
    for (let y = 6; y < 24; y++) for (let x = 0; x < 24; x++) if (Math.hypot((x - 11.5) / 11.5, (y - 16) / 9.5) < 1) px(x, y, r() < 0.35 ? leaf : deep);
    const big = season === 'summer';
    for (let i = 0; i < (big ? 7 : 8); i++) {
      const a = i * 2.4 + seed, d = big ? 6 : 7.5, x = 10 + Math.cos(a) * d * (i % 3 ? 1 : 0.3), y = 13 + Math.sin(a) * (big ? 4.5 : 5.5) * (i % 3 ? 1 : 0.4);
      if (big) { px(x - 1, y, dim, 6, 5); px(x, y - 1, petal, 4, 5); px(x - 1, y, petal, 5, 3); px(x + (i % 2), y, 0xe8f4ff, 2, 1); px(x + 2, y + 2, 0xd8e8ff); }
      else { px(x - 1, y, dim, 5, 4); px(x, y - 1, petal, 3, 4); px(x - 1, y, petal, 5, 2); px(x + 1, y, 0xffd84a, 1, 2); }
    }
  });
}
/** The head of a buk drum: red rim, hide, and the three-coloured swirl. */
const drumHead = (): Canvas => makeCanvas(22, 22, (c) => {
  for (let y = 0; y < 22; y++) for (let x = 0; x < 22; x++) {
    const dx = x - 10.5, dy = y - 10.5, d = Math.hypot(dx, dy);
    if (d > 10.9) continue;
    const swirl = ((Math.atan2(dy, dx) + d * 0.42) / (Math.PI * 2) + 2) % 1;
    c.fillStyle = d > 9.6 ? '#6a1c1c' : d > 8.2 ? '#d8432e' : d > 6 ? '#f4e8cc' : swirl < 0.34 ? '#d83a34' : swirl < 0.67 ? '#2a5ac0' : '#f4c030';
    c.fillRect(x, y, 1, 1);
  }
});
const flame = (n: number): Canvas => makeCanvas(18, 26, (c) => {
  for (let y = 0; y < 26; y++) for (let x = 0; x < 18; x++) {
    const h = (25 - y) / 25, mid = 8.5 + Math.sin(h * 5 + n * 2.1) * 2.6 * h, w = 8 * Math.pow(1 - h, 0.7) * (0.82 + 0.18 * Math.sin(h * 11 + n * 2)), d = Math.abs(x - mid) / Math.max(0.1, w);
    if (d > 1) continue;
    const heat = (1 - d) * (1.15 - h);
    c.fillStyle = heat > 0.62 ? '#fff0a8' : heat > 0.36 ? '#ffc040' : heat > 0.14 ? '#ff8420' : '#d8401a'; c.fillRect(x, y, 1, 1);
  }
});
const step = (legs: FramePose['legs'], bob: 0 | 1, swing: -1 | 0 | 1): FramePose => ({ legs, bob, blink: false, look: 0, swing });
const FRAMES: FramePose[] = [step('stand', 0, 0), step('stand', 1, 0), step('stepL', 1, 1), step('stepR', 1, -1)];
function figure(look: AvatarSettings, i: number, carry: number | null): Canvas {
  return makeCanvas(FW, FH, (c) => {
    const img = c.createImageData(FW, FH); img.data.set(renderFrame(look, FRAMES[i])); c.putImageData(img, 0, 0);
    if (carry === null) return;
    // A little lantern on a stick, held out to the side.
    const px = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    px(18, 12, 1, 9, '#3a2418'); px(18, 12, 4, 1, '#3a2418'); px(19, 13, 5, 6, '#8a3a1a'); px(20, 14, 3, 4, hex(carry)); px(21, 15, 1, 2, '#ffffff');
  });
}
const crowdLook = (r: () => number): AvatarSettings => {
  const n = (k: number) => Math.floor(r() * k), body = r() < 0.5 ? 'male' : 'female';
  return { body, hair: n(HAIRSTYLES[body].length), hairColor: n(HAIR_COLORS.length), skin: n(SKIN_TONES.length), outfit: n(OUTFITS.length), top: n(CLOTH_COLORS.length), bottom: n(CLOTH_COLORS.length) };
};
/** Rows of woven, ribbed paper: brightest across the middle, where the candle is. */
const paper = (): Canvas => makeCanvas(16, 16, (c) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = Math.round((1 - Math.abs(y - 8.5) / 14) * (y % 3 === 0 ? 172 : 255)); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, y, 1, 1); }
});
const grain = (): Canvas => makeCanvas(16, 16, (c: Ctx) => {
  const r = rng(8);
  c.fillStyle = '#e4e4e4'; c.fillRect(0, 0, 16, 16);
  for (let i = 0; i < 46; i++) { c.fillStyle = r() < 0.5 ? '#ffffff' : '#c2c2c2'; c.fillRect(Math.floor(r() * 16), Math.floor(r() * 16), 1 + Math.floor(r() * 5), 1); }
});

// ---------- the kit ----------
interface Sprite { cells: number[]; at: V3; w: number; h: number; tint: THREE.Color; lean: number; phase: number; move: 'stand' | 'stroll' | 'drum' | 'sway' | 'flame' | 'still'; flip: boolean }
interface Hanger { at: V3; scale: number; color: THREE.Color; phase: number }

export interface FestivalOptions {
  /** Light on the pixel sprites, which take none from the set: the colour of its night or its evening. */
  tint: number;
  /** How far the lanterns, bulbs and fire outshine the set. */
  power?: number;
  seed?: number;
}

export class Festival3D extends THREE.Group {
  private look: SeasonLook;
  private market: boolean;
  private r: () => number;
  private power: number;
  private tint: THREE.Color;
  private solids: THREE.BufferGeometry[] = [];
  private lit: THREE.BufferGeometry[] = [];
  private hangers: Hanger[] = [];
  private halos: { at: V3; size: number; color: THREE.Color }[] = [];
  private art: Canvas[] = [];
  private sprites: Sprite[] = [];
  private drift: { at: V3; size: V3; n: number; px: number } | null = null;

  private hang: THREE.InstancedMesh | null = null;
  private quads: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private uvs: [u0: number, v0: number, u1: number, v1: number][] = [];
  private petals: THREE.InstancedMesh | null = null;
  private frame = -1;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();
  private p = new THREE.Vector3();

  constructor(private dress: FestivalDress, o: FestivalOptions) {
    super();
    this.look = SEASON_LOOKS[dress.season]; this.market = dress.id === 'market';
    this.power = o.power ?? 1; this.tint = new THREE.Color(o.tint); this.r = rng((o.seed ?? 1) * 977 + (this.market ? 1 : 2));
  }

  // ---------- pieces ----------
  /** Season colours strong enough to stripe against cream cloth. */
  private cloth(i: number): number {
    const strong = this.look.colors.filter((c) => { const v = [c >> 16, (c >> 8) & 255, c & 255], top = Math.max(...v); return (top - Math.min(...v)) / top > 0.3; });
    return strong[i % strong.length];
  }
  private color(i: number): number { return this.look.colors[i % 3]; }
  private paint(g: THREE.BufferGeometry, color: number, k = 1): THREE.BufferGeometry {
    const n = g.attributes.position.count, c = new THREE.Color(color).multiplyScalar(k), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    return g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  /** A painted box, `size` and `at` in the space of `m`. Its grain runs at one texel per art pixel. */
  private slab(m: THREE.Matrix4, size: [number, number, number], at: [number, number, number], color: number, tip = 0): void {
    const [w, h, d] = size, g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 8); uv.setXY(i, uv.getX(i) * (f ? w : d), uv.getY(i) * (f === 1 ? d : h)); }
    g.rotateX(tip).translate(...at).applyMatrix4(m);
    this.solids.push(this.paint(g, color));
  }
  private shine(m: THREE.Matrix4, size: [number, number, number], at: [number, number, number], color: number, k: number): void {
    this.lit.push(this.paint(new THREE.BoxGeometry(...size).translate(...at).applyMatrix4(m), color, k * this.power));
  }
  private place(at: V3, scale: number, turn = 0): THREE.Matrix4 { return new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), turn), v3(scale, scale, scale)); }
  private sprite(cells: Canvas[], at: V3, scale: number, o: Partial<Pick<Sprite, 'lean' | 'phase' | 'move' | 'flip'>> & { tint?: THREE.Color } = {}): void {
    const first = this.art.length; this.art.push(...cells);
    this.sprites.push({ cells: cells.map((_, i) => first + i), at: at.clone(), w: cells[0].width * U * scale, h: cells[0].height * U * scale, tint: o.tint ?? this.tint, lean: o.lean ?? 0, phase: o.phase ?? this.r() * 6, move: o.move ?? 'still', flip: o.flip ?? false });
  }

  /** A pole for a string to hang from. Returns its top. */
  mast(at: V3, h: number, scale = 1): V3 {
    const m = this.place(at, 1);
    this.slab(m, [0.2 * scale, h, 0.2 * scale], [0, h / 2, 0], DARK); this.slab(m, [0.38 * scale, 0.14 * scale, 0.38 * scale], [0, h, 0], WOOD);
    return at.clone().setY(at.y + h);
  }

  /** Planks on posts for the festival to stand on, where a set has only water. Their top is at `y`. */
  floor(x: [number, number], z: [number, number], y: number): this {
    const m = this.place(v3(0, y, 0), 1), n = Math.round((x[1] - x[0]) / 0.62), w = (x[1] - x[0]) / n, mid = (z[0] + z[1]) / 2;
    for (let i = 0; i < n; i++) this.slab(m, [w * 0.92, 0.16, z[1] - z[0] + this.r() * 0.2], [x[0] + (i + 0.5) * w, -0.08, mid], [0xa8744a, 0x9a6842, 0xb27e52][Math.floor(this.r() * 3)]);
    for (const e of z) this.slab(m, [x[1] - x[0], 0.28, 0.22], [(x[0] + x[1]) / 2, -0.3, e], DARK);
    for (const px of [x[0] + 0.3, (x[0] + x[1]) / 2, x[1] - 0.3]) this.slab(m, [0.36, y + 2.4, 0.36], [px, -(y + 2.4) / 2, z[0] + 0.2], DARK);
    return this;
  }

  /** Paper lanterns at the market, pennants with small bulbs between them at the surf festival. */
  string(a: V3, b: V3, o: { count: number; sag: number; scale?: number }): this {
    const k = o.scale ?? 1, at = (u: number) => a.clone().lerp(b, u).add(v3(0, -Math.sin(Math.PI * u) * o.sag, 0));
    const line = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(i / 8))), 24, 0.03 * k, 4);
    this.solids.push(this.paint(line, 0x2a1a20));
    const n = this.market ? o.count : o.count * 2;
    for (let i = 0; i < n; i++) {
      const p = at((i + 0.5) / n), c = this.color(i);
      this.hangers.push({ at: p, scale: k, color: new THREE.Color(c).multiplyScalar(this.market ? 1.5 * this.power : 1), phase: i * 1.3 + a.x });
      if (this.market) this.halos.push({ at: p.clone().add(v3(0, -0.5 * k, 0.1 * k)), size: 2.6 * k, color: new THREE.Color(c).multiplyScalar(0.34) });
      else if (i % 2) { const q = at(i / n); this.shine(this.place(q, k), [0.2, 0.26, 0.2], [0, -0.16, 0], LAMP, 2); this.halos.push({ at: q.add(v3(0, -0.16 * k, 0.1 * k)), size: 1.3 * k, color: new THREE.Color(LAMP).multiplyScalar(0.34) }); }
    }
    return this;
  }

  /** A food stall, 4 wide and 3.5 tall, facing +z with its base middle at `at`. */
  stall(at: V3, scale: number, o: { turn?: number; keeper?: boolean } = {}): this {
    const m = this.place(at, scale, o.turn), put = (x: number, y: number, z: number) => v3(x, y, z).applyMatrix4(m), n = this.sprites.length;
    this.slab(m, [4, 1.1, 1.1], [0, 0.55, 0.25], WOOD); this.slab(m, [4.2, 0.14, 1.35], [0, 1.16, 0.3], 0xb88050);
    for (let i = 0; i < 5; i++) this.slab(m, [0.74, 0.7, 0.05], [-1.6 + i * 0.8, 0.66, 0.83], i % 2 ? CREAM : this.cloth(n));
    for (const x of [-1.95, 1.95]) for (const z of [-0.95, 0.85]) this.slab(m, [0.14, z > 0 ? 2.75 : 3.2, 0.14], [x, z > 0 ? 1.375 : 1.6, z], DARK);
    // Lamplight on the cloth behind the keeper.
    this.shine(m, [3.7, 1.75, 0.06], [0, 2.05, -0.95], 0xe88a48, 0.62);
    this.slab(m, [3.7, 0.1, 0.4], [0, 2.1, -0.75], WOOD);
    for (let i = 0; i < 6; i++) this.slab(m, [0.3, 0.34, 0.26], [-1.5 + i * 0.6, 2.32, -0.75], [0xe0402a, CREAM, 0x7cc456, 0xf5d94a, 0x3fc6c0, 0xe86a8a][(i + n) % 6]);
    for (let i = 0; i < 8; i++) {
      const x = -2.03 + (i + 0.5) * 0.5075, c = i % 2 ? CREAM : this.cloth(n);
      this.slab(m, [0.5075, 0.1, 2.5], [x, 3.12, 0.12], c, 0.24); this.slab(m, [0.5075, i % 2 ? 0.3 : 0.4, 0.06], [x, i % 2 ? 2.68 : 2.63, 1.34], c);
    }
    // Tonight's wares: skewers and dumpling steamers, or shaved ice and fruit.
    for (let i = 0; i < 4; i++) {
      const x = -1.35 + i * 0.9;
      if (this.market) { this.slab(m, [0.6, 0.2, 0.46], [x, 1.33, 0.45], 0xd8b07a); this.slab(m, [0.44, 0.14, 0.34], [x, 1.48, 0.45], i % 2 ? 0xf4ecd8 : 0xd86a34); }
      else { this.slab(m, [0.34, 0.24, 0.34], [x, 1.35, 0.45], 0xf0f4f4); this.slab(m, [0.28, 0.24, 0.28], [x, 1.58, 0.45], [0xff7a9a, 0xffd24a, 0x7ae0f0, 0xff9a3a][i]); }
    }
    this.shine(m, [3.5, 0.08, 0.08], [0, 2.62, 1.05], LAMP, 1.5);
    this.halos.push({ at: put(0, 2.1, 0.9), size: 5 * scale, color: new THREE.Color(FLAME).multiplyScalar(0.2) });
    for (const x of [-1.95, 1.95]) if (this.market) this.hangers.push({ at: put(x, 2.62, 1.42), scale: scale * 0.72, color: new THREE.Color(this.color(1)).multiplyScalar(1.5 * this.power), phase: x + at.x });
    if (o.keeper !== false) this.person(put(0.35, 0.42, -0.4), scale * 1.08, 'stand');
    return this;
  }

  private person(at: V3, scale: number, move: Sprite['move'], tint?: THREE.Color): void {
    const look = crowdLook(this.r), carry = move !== 'drum' && this.market && this.r() < 0.4 ? this.color(Math.floor(this.r() * 3)) : null;
    this.sprite(FRAMES.map((_, i) => figure(look, i, carry)), at, scale, { move, tint, flip: this.r() < 0.5 });
  }
  /** Festival-goers with their feet at each spot. `stroll` ones wander a little to either side. */
  crowd(spots: { at: V3; scale: number; stroll?: boolean }[]): this {
    for (const s of spots) this.person(s.at, s.scale, s.stroll ? 'stroll' : 'stand');
    return this;
  }

  /** What the festival is about, about 4 wide: two drums and their players, or a bonfire with boards standing round it. */
  heart(at: V3, scale: number): this {
    const m = this.place(at, scale), put = (x: number, y: number, z: number) => v3(x, y, z).applyMatrix4(m);
    if (this.market) {
      const head = drumHead();
      for (const [x, k] of [[-0.95, 1], [0.95, 1.25]]) {
        this.solids.push(this.paint(new THREE.CylinderGeometry(0.62 * k, 0.62 * k, 0.8, 12).rotateX(Math.PI / 2).translate(x, 0.4 + 0.68 * k, 0).applyMatrix4(m), 0xb02c20));
        for (const s of [-1, 1]) this.slab(m, [0.12, 0.8, 0.5], [x + s * 0.36 * k, 0.4, 0], DARK);
        this.person(put(x + 0.1, 0.1, -0.7), scale, 'drum');
        this.sprite([head], put(x, 0.4 + 0.68 * k - 0.69 * k, 0.43), scale * k);
      }
      return this;
    }
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; this.slab(this.place(put(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.6), scale, a), [0.36, 0.3, 0.34], [0, 0.13, 0], 0x5a5466); }
    for (const a of [0.5, -0.5, 1.9]) { const g = new THREE.CylinderGeometry(0.11, 0.13, 1.6, 6).rotateZ(1.15).rotateY(a).translate(0, 0.4, 0).applyMatrix4(m); this.solids.push(this.paint(g, 0x5a3424)); }
    const hot = new THREE.Color(1.75, 1.6, 1.4).multiplyScalar(this.power), cells = [0, 1, 2, 3].map(flame);
    this.sprite(cells, put(0, 0.35, 0.1), scale * 1.25, { move: 'flame', tint: hot, phase: 0 }); this.sprite(cells, put(-0.32, 0.3, 0.2), scale * 0.75, { move: 'flame', tint: hot, phase: 2 }); this.sprite(cells, put(0.34, 0.3, 0.25), scale * 0.65, { move: 'flame', tint: hot, phase: 3, flip: true });
    this.halos.push({ at: put(0, 1.2, 0.3), size: 5.5 * scale, color: new THREE.Color(FLAME).multiplyScalar(0.36) });
    return this;
  }

  /** Surfboards stood on their tails: a festival's worth, in the season's colours. Nothing at the market. */
  boards(at: V3, scale: number, n = 3): this {
    if (this.market) return this;
    const m = this.place(at, scale), css = (i: number) => hex(this.color(i));
    for (let i = 0; i < n; i++) {
      const art = makeCanvas(20, 52, (c) => drawBoard(c, { shape: ['longboard', 'fish', 'shortboard'][i % 3], baseColor: css(i), stripeColor: i % 2 ? '#f4ead2' : css(i + 1), decal: i % 3 === 1 ? 'sunset' : 'stripe', fins: 'thruster' }, { cx: 10, cy: 26, len: i % 3 === 1 ? 42 : 50 }));
      this.sprite([art], v3((i - (n - 1) / 2) * 1.15, 0, -i * 0.05).applyMatrix4(m), scale, { lean: (i % 2 ? 1 : -1) * 0.07 });
    }
    this.slab(m, [n * 1.15 + 0.3, 0.14, 0.14], [0, 1.3, -0.35], WOOD);
    for (const s of [-1, 1]) this.slab(m, [0.14, 1.5, 0.14], [s * (n * 0.575 + 0.05), 0.75, -0.35], DARK);
    return this;
  }

  /** The season's flowers in a wooden trough, `n` plants wide. */
  planter(at: V3, scale: number, n = 2): this {
    const m = this.place(at, scale), w = n * 0.95 + 0.3;
    this.slab(m, [w, 0.55, 0.7], [0, 0.28, 0], WOOD); this.slab(m, [w + 0.12, 0.12, 0.8], [0, 0.55, 0], 0xb88050);
    for (let i = 0; i < n; i++) this.sprite([plant(this.dress.season, this.look, i * 3 + 2)], v3((i - (n - 1) / 2) * 0.95, 0.5, 0.05 + (i % 2) * 0.12).applyMatrix4(m), scale, { move: 'sway' });
    return this;
  }

  /** Petals on the wind inside a box centred on `at`. `px` is how many art pixels wide one is. */
  petalsIn(at: V3, size: V3, n: number, px = 1): this { this.drift = { at, size, n, px }; return this; }
  /** A warm light over the party, without a shadow. Two a set at most. */
  lamp(at: V3, power: number, reach: number): this { const l = new THREE.PointLight(FLAME, power, reach, 1.5); l.position.copy(at); this.add(l); return this; }

  // ---------- building ----------
  finish(): this {
    const flat = (list: THREE.BufferGeometry[], mat: THREE.Material): THREE.Mesh => { const g = mergeGeometries(list); for (const o of list) o.dispose(); list.length = 0; const o = new THREE.Mesh(g, mat); this.add(o); return o; };
    const map = pixTex(grain()); map.wrapS = map.wrapT = THREE.RepeatWrapping;
    if (this.solids.length) { const o = flat(this.solids, new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.85 })); o.castShadow = o.receiveShadow = true; }
    if (this.lit.length) flat(this.lit, new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.buildHangers(); this.buildHalos(); this.buildSprites(); this.buildPetals();
    this.tick(0, false);
    return this;
  }
  private buildHangers(): void {
    if (!this.hangers.length) return;
    let g: THREE.BufferGeometry, mat: THREE.Material;
    if (this.market) {
      const body = new THREE.LatheGeometry([[0.2, -0.92], [0.4, -0.78], [0.47, -0.55], [0.4, -0.3], [0.2, -0.16]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
      const cap = (y: number) => this.paint(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 10).translate(0, y, 0), 0x2a1410);
      g = mergeGeometries([this.paint(body, 0xffffff), cap(-0.13), cap(-0.95), this.paint(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 5).translate(0, -1.14, 0), 0xc04030)]);
      mat = new THREE.MeshBasicMaterial({ map: pixTex(paper()), vertexColors: true });
    } else {
      g = new THREE.BufferGeometry().setFromPoints([v3(-0.36, 0, 0), v3(0, -0.92, 0), v3(0.36, 0, 0)]); g.computeVertexNormals();
      mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 0.05 });
    }
    const o = this.hang = new THREE.InstancedMesh(g, mat, this.hangers.length);
    this.hangers.forEach((h, i) => o.setColorAt(i, h.color));
    o.frustumCulled = false; this.add(o);
  }
  private buildHalos(): void {
    if (!this.halos.length) return;
    const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex(glow(64, 2.4), { smooth: true }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), this.halos.length);
    this.halos.forEach((h, i) => { o.setMatrixAt(i, this.m.makeScale(h.size, h.size, 1).setPosition(h.at)); o.setColorAt(i, h.color); });
    o.frustumCulled = false; o.renderOrder = 2; this.add(o);
  }
  private buildSprites(): void {
    if (!this.sprites.length) return;
    // Shelves of cells, a clear pixel apart.
    const W = 512, spots: [number, number][] = [];
    let x = 0, y = 0, row = 0;
    for (const c of this.art) { if (x + c.width > W) { x = 0; y += row + 1; row = 0; } spots.push([x, y]); x += c.width + 1; row = Math.max(row, c.height); }
    const H = y + row, sheet = makeCanvas(W, H, (ctx) => this.art.forEach((c, i) => ctx.drawImage(c, ...spots[i])));
    this.uvs = this.art.map((c, i) => [spots[i][0] / W, 1 - (spots[i][1] + c.height) / H, (spots[i][0] + c.width) / W, 1 - spots[i][1] / H]);
    this.art.length = 0;
    const n = this.sprites.length, col = new Float32Array(n * 12), index: number[] = [], g = new THREE.BufferGeometry();
    this.sprites.forEach((s, i) => { for (let j = 0; j < 4; j++) col.set([s.tint.r, s.tint.g, s.tint.b], i * 12 + j * 3); index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); });
    for (const [name, k] of [['position', 3], ['uv', 2]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 4 * k), k).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(index);
    this.quads = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: pixTex(sheet), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.quads.frustumCulled = false; this.add(this.quads);
  }
  private buildPetals(): void {
    if (!this.drift) return;
    const o = this.petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(this.drift.px * U, this.drift.px * U), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.look.petal).multiply(this.tint).multiplyScalar(1.3), side: THREE.DoubleSide }), this.drift.n);
    o.frustumCulled = false; this.add(o);
  }

  // ---------- every frame ----------
  /** `still`: reduced motion. Everything keeps the pose it was built in. */
  tick(t: number, still: boolean): void {
    if (still && this.frame >= 0) return;
    const { m, q, e, s, p } = this;
    if (this.hang) {
      this.hangers.forEach((h, i) => { const w = Math.sin(t * 1.3 + h.phase); q.setFromEuler(this.market ? e.set(0, 0, w * 0.1) : e.set(w * 0.28, 0, w * 0.06)); this.hang!.setMatrixAt(i, m.compose(h.at, q, s.setScalar(h.scale))); });
      this.hang.instanceMatrix.needsUpdate = true;
    }
    if (this.petals && this.drift) {
      const { at, size, n } = this.drift;
      for (let i = 0; i < n; i++) {
        const a = (i * 0.618) % 1, b = (i * 0.755) % 1, k = (b + t * (0.03 + a * 0.025)) % 1;
        p.set(at.x + (((a + k * 0.35) % 1) - 0.5) * size.x + Math.sin(t + i) * 0.3, at.y + (0.5 - k) * size.y, at.z + (((i * 0.43) % 1) - 0.5) * size.z);
        this.petals.setMatrixAt(i, m.compose(p, q.setFromEuler(e.set(t * (0.7 + a), i, t * 0.5 + i)), s.set(1.5, 1, 1)));
      }
      this.petals.instanceMatrix.needsUpdate = true;
    }
    // Ten poses a second is all the pixel art has.
    const f = Math.floor(t * 10);
    if (f === this.frame || !this.quads) return;
    this.frame = f; this.pose(f / 10);
  }
  private pose(t: number): void {
    const pos = this.quads!.geometry.attributes.position, uv = this.quads!.geometry.attributes.uv;
    this.sprites.forEach((s, i) => {
      const w = t + s.phase;
      let cell = 0, x = s.at.x, y = s.at.y, lean = s.lean, flip = s.flip;
      if (s.move === 'stand') cell = Math.floor(w * 1.8) % 2;
      else if (s.move === 'flame') cell = Math.floor(w * 7) % 4;
      else if (s.move === 'sway') lean = Math.sin(w * 1.1) * 0.06;
      else if (s.move === 'drum') { const beat = Math.floor(w * 4) % 4; cell = [2, 0, 3, 0][beat]; y += beat % 2 ? 0 : s.h / FH; }
      else if (s.move === 'stroll') {
        // Out, a pause, back, a pause.
        const k = (w * 0.05) % 1, go = Math.min(1, Math.max(0, k < 0.5 ? k * 2.5 : (1 - k) * 2.5)), on = go > 0 && go < 1;
        x += (go - 0.5) * s.w * 1.8; cell = on ? [2, 0, 3, 0][Math.floor(w * 6) % 4] : Math.floor(w * 1.8) % 2; if (on) flip = k > 0.5;
      }
      const [u0, v0, u1, v1] = this.uvs[s.cells[cell]], a = flip ? u1 : u0, b = flip ? u0 : u1;
      const c = Math.cos(lean), d = Math.sin(lean), h = s.w / 2;
      const put = (j: number, dx: number, dy: number, u: number, v: number) => { pos.setXYZ(i * 4 + j, x + dx * c + dy * d, y + dy * c - dx * d, s.at.z); uv.setXY(i * 4 + j, u, v); };
      put(0, -h, 0, a, v0); put(1, h, 0, b, v0); put(2, -h, s.h, a, v1); put(3, h, s.h, b, v1);
    });
    pos.needsUpdate = uv.needsUpdate = true;
  }
}
