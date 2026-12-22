// The big board on the shaping stands: one canvas texture at world-pixel resolution that is really
// sanded, painted, taped and waxed. It holds the state of the work (roughness along the outline, paint
// and shine per pixel) and paints it; the scene feeds it tool strokes and reads the scores back.
import Phaser from 'phaser';
import { PAINT, POLISH, SAND, type DecalId, type FinId, type ShapeId } from '../../config/surfboardData';
import { FOAM, INK, finSpots, halfWidth, inDecal, insideBoard, shapeOf, tone } from './boardArt';
import { bayer } from '../art';

export const BW = 344, BH = 96; // texture size
const CX = BW / 2, CY = 44; // board centre in the texture
const RAIL = 5; // visible thickness under the near edge
const SEGS = 104;

const noise = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const pack = (c: readonly [number, number, number], a = 255) => ((a << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
const NOISE = Float32Array.from({ length: BW * BH }, (_, i) => noise(i % BW, Math.floor(i / BW)));
const BRISTLE = Float32Array.from({ length: BH }, (_, y) => noise(y, 3));
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export type Coat = 'base' | 'decal';

export class WorkBoard {
  readonly image: Phaser.GameObjects.Image;
  shape: ShapeId | null = null;
  fins: FinId | null = null;
  // Outline: `path` is one lap in board-local px, nose to the right.
  path: { x: number; y: number }[] = [];
  work = new Float32Array(SEGS); // 0 rough to 1 smooth
  private over = new Float32Array(SEGS);
  private dent = new Float32Array(SEGS);
  private jag = new Float32Array(SEGS);
  dings = 0;
  private sandDist = 0;
  private wildDist = 0;
  // Paint
  coat: Coat | null = null;
  decal: DecalId = 'stripe';
  taped = false;
  private baseRamp: Uint32Array | null = null;
  private inkRamp: Uint32Array | null = null;
  private wet = false;
  baseCover = new Float32Array(BW * BH);
  private inkCover = new Float32Array(BW * BH);
  private mask = new Uint8Array(BW * BH); // 1 decal, 2 tape, 0 open board
  spill = 0;
  private brushDist = 0;
  private brushWild = 0;
  // Polish
  gloss = new Float32Array(BW * BH);
  private steady = 0;
  private rubbed = 0;
  // Geometry per pixel
  private seg = new Int16Array(BW * BH);
  private depth = new Float32Array(BW * BH); // signed distance to the target outline, + inside
  private ny = new Float32Array(BW * BH);
  private u = new Float32Array(BW * BH);
  private rail = new Float32Array(BW * BH); // v relative to the local half-width
  private solid = new Uint8Array(BW * BH);
  private area = 1;
  private decalArea = 1;
  private len = 0;
  private half = 0;
  private dirty = true;
  private tex: Phaser.Textures.CanvasTexture;
  private img: ImageData;
  private px: Uint32Array;
  private bareRamp: Uint32Array;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    if (scene.textures.exists('surf-work')) scene.textures.remove('surf-work');
    this.tex = scene.textures.createCanvas('surf-work', BW, BH)!;
    this.img = this.tex.getContext().createImageData(BW, BH);
    this.px = new Uint32Array(this.img.data.buffer);
    this.bareRamp = this.ramp(FOAM);
    this.image = scene.add.image(x - CX, y - CY, 'surf-work').setOrigin(0);
  }

  /** 9 tones, dark to light: index 4 is the flat color. */
  private ramp(c: number): Uint32Array { return Uint32Array.from([-0.52, -0.38, -0.24, -0.11, 0, 0.14, 0.32, 0.6, 0.9].map((k) => pack(tone(c, k)))); }

  /** World to board-local (origin at the board's centre). */
  local(wx: number, wy: number): { x: number; y: number } { return { x: wx - this.image.x - CX, y: wy - this.image.y - CY }; }
  world(x: number, y: number): { x: number; y: number } { return { x: x + this.image.x + CX, y: y + this.image.y + CY }; }
  get length(): number { return this.len; }
  get halfW(): number { return this.half; }
  onBoard(x: number, y: number, margin = 0): boolean {
    const i = this.at(x, y);
    return i >= 0 && this.depth[i] > -margin;
  }
  private at(x: number, y: number): number {
    const px = Math.round(x + CX), py = Math.round(y + CY);
    return px < 0 || py < 0 || px >= BW || py >= BH ? -1 : py * BW + px;
  }

  // ------------------------------------------------------------------ stage 1: shape and sand

  /** Put a fresh, rough-cut blank on the stands. */
  setShape(shape: ShapeId): void {
    this.shape = shape;
    const { len, half } = shapeOf(shape);
    this.len = len; this.half = half;
    // One lap of the outline: along the far edge to the nose, back along the near edge, round the tail.
    const pts: { x: number; y: number }[] = [];
    const N = Math.round(len);
    for (let i = 0; i <= N; i++) pts.push({ x: (i / N - 0.5) * len, y: -halfWidth(shape, i / N) * half });
    for (let i = N; i >= 0; i--) pts.push({ x: (i / N - 0.5) * len, y: halfWidth(shape, i / N) * half });
    const tail = halfWidth(shape, 0) * half;
    if (shape === 'fish') {
      const deep = 0.13 * len;
      const inner = 0.42 * half;
      for (let y = tail; y > -tail; y -= 0.6) pts.push({ x: -len / 2 + Math.max(0, deep * (1 - Math.abs(y) / inner)), y });
    } else for (let y = tail; y > -tail; y--) pts.push({ x: -len / 2, y });
    // Resample evenly so every segment is the same length of outline.
    let total = 0;
    const acc = pts.map((p, i) => (i ? (total += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y)) : 0));
    this.path = [];
    let k = 0;
    const M = Math.round(total);
    for (let i = 0; i < M; i++) {
      const d = (i / M) * total;
      while (k < pts.length - 2 && acc[k + 1] < d) k++;
      const f = clamp01((d - acc[k]) / Math.max(0.001, acc[k + 1] - acc[k]));
      this.path.push({ x: pts[k].x + (pts[k + 1].x - pts[k].x) * f, y: pts[k].y + (pts[k + 1].y - pts[k].y) * f });
    }
    // Distance field and nearest outline segment per pixel.
    let area = 0;
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      const lx = x - CX, ly = y - CY, i = y * BW + x;
      let best = 1e9, bj = 0;
      for (let j = 0; j < M; j += 2) {
        const dx = this.path[j].x - lx, dy = this.path[j].y - ly, d = dx * dx + dy * dy;
        if (d < best) { best = d; bj = j; }
      }
      const u = lx / len + 0.5, v = ly / half, inside = insideBoard(shape, u, v);
      const d = Math.sqrt(best);
      this.depth[i] = inside ? Math.max(0.01, d) : -d;
      this.seg[i] = Math.min(SEGS - 1, Math.floor((bj / M) * SEGS));
      this.ny[i] = d > 0.5 ? (inside ? 1 : -1) * ((this.path[bj].y - ly) / d) : Math.sign(ly);
      this.u[i] = u;
      this.rail[i] = v / Math.max(0.25, halfWidth(shape, clamp01(u)));
      if (inside) area++;
    }
    this.area = area;
    this.work.fill(0); this.over.fill(0); this.dent.fill(0);
    for (let s = 0; s < SEGS; s++) this.jag[s] = 1.5 + noise(Math.floor(s / 2), 7) * 4.5;
    // The slot of a swallow tail is awkward to reach, so it comes half done.
    for (let s = 0; s < SEGS; s++) { const p = this.path[Math.floor(((s + 0.5) / SEGS) * M)]; if (shape === 'fish' && p.x > -len / 2 + 1 && p.x < -len * 0.35 && Math.abs(p.y) < 0.42 * half) this.work[s] = 0.5; }
    this.dings = 0; this.sandDist = 0; this.wildDist = 0;
    this.dirty = true;
  }

  setFins(f: FinId): void { this.fins = f; this.dirty = true; }

  get smooth(): number { let n = 0; for (const w of this.work) n += Math.min(1, w); return this.shape ? Math.min(1, n / SEGS / 0.96) : 0; }

  /** Take off the last rough specks once the edge counts as smooth. */
  finishSanding(): void { this.work.fill(1); this.dirty = true; }

  /** Work the block from one spot to another. Returns how hard it bit (0-1) and whether a ding appeared. */
  sand(x: number, y: number, step: number, speed: number): { bite: number; ding: boolean } {
    if (!this.shape) return { bite: 0, ding: false };
    const M = this.path.length;
    const wild = clamp01((speed - SAND.calm) / (SAND.wild - SAND.calm));
    const bite = 1 - (1 - SAND.wildBite) * wild;
    let hit = 0, ding = false;
    for (let s = 0; s < SEGS; s++) {
      const p = this.path[Math.min(M - 1, Math.round(((s + 0.5) / SEGS) * M))];
      const d = Math.hypot(p.x - x, p.y - y);
      if (d > SAND.reach) continue;
      const add = step * SAND.perPx * (1 - (d / SAND.reach) * 0.6) * bite;
      const near = 1 - d / SAND.reach;
      if (this.work[s] < 1) { hit = Math.max(hit, near); this.work[s] = Math.min(1, this.work[s] + add); if (this.work[s] > 0.96) this.work[s] = 1; continue; }
      hit = Math.max(hit, near * 0.25);
      if (this.dent[s] || d > SAND.reach * 0.75) continue;
      this.over[s] += add;
      // Nose and tail get touched from both sides, so they forgive more.
      const tip = Math.abs(p.x) > this.len * 0.42 ? 2 : 1;
      if (this.over[s] > SAND.ding * tip) {
        this.dings++; ding = true;
        for (let k = -3; k <= 3; k++) { const q = (s + k + SEGS) % SEGS; this.dent[q] = Math.max(this.dent[q], k === 0 ? 3.4 : Math.abs(k) === 1 ? 2.2 : 0.01); }
      }
    }
    if (hit > 0) { this.sandDist += step; this.wildDist += step * wild; this.dirty = true; }
    return { bite: hit * bite, ding };
  }

  sandScore(): number {
    const wild = this.sandDist ? this.wildDist / this.sandDist : 0;
    return Math.round(100 * clamp01(this.smooth / 0.985) - Math.min(42, this.dings * 6) - Math.min(35, wild * 80));
  }

  // ------------------------------------------------------------------ stage 2: paint

  setBase(color: number): void {
    this.coat = 'base';
    this.baseRamp = this.ramp(color);
    this.baseCover.fill(0);
    this.wet = true; this.spill = 0; this.brushDist = this.brushWild = 0;
    this.dirty = true;
  }

  /** Mask off a decal with tape, ready to paint. */
  setDecal(decal: DecalId, color: number): void {
    this.coat = 'decal';
    this.decal = decal;
    this.inkRamp = this.ramp(color);
    this.inkCover.fill(0);
    this.brushDist = this.brushWild = 0;
    this.taped = true;
    this.buildMask();
    this.dirty = true;
  }

  private buildMask(): void {
    const aspect = this.len / this.half, t = PAINT.tape;
    this.mask.fill(0);
    let area = 0;
    const isDecal = (x: number, y: number) => inDecal(this.decal, (x - CX) / this.len + 0.5, (y - CY) / this.half, aspect);
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      const i = y * BW + x;
      if (this.depth[i] <= 0) continue;
      if (isDecal(x, y)) { this.mask[i] = 1; area++; continue; }
      for (let a = 0; a < 16; a++) {
        const c = Math.cos((a / 16) * Math.PI * 2), s = Math.sin((a / 16) * Math.PI * 2);
        if (isDecal(x + c * t, y + s * t) || isDecal(x + c * t * 0.5, y + s * t * 0.5)) { this.mask[i] = 2; break; }
      }
    }
    this.decalArea = Math.max(1, area);
  }

  /** Lay paint at a point. `step` is travel since the last call. Returns 0 off the board, else 1. */
  brush(x: number, y: number, step: number, speed: number): number {
    if (!this.coat) return 0;
    const wild = clamp01((speed - PAINT.calm) / (PAINT.wild - PAINT.calm));
    const load = PAINT.load * (1 - (1 - PAINT.wildLoad) * wild) * (step / 3);
    const base = this.coat === 'base';
    const rx = base ? PAINT.brush.rx : PAINT.detail, ry = base ? PAINT.brush.ry : PAINT.detail;
    const cover = base ? this.baseCover : this.inkCover;
    const cx = Math.round(x + CX), cy = Math.round(y + CY);
    let hit = 0;
    for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) {
      const px = cx + i, py = cy + j;
      if (px < 0 || py < 0 || px >= BW || py >= BH) continue;
      if ((i / rx) ** 2 + (j / ry) ** 2 > 1.05) continue;
      const k = py * BW + px;
      if (this.depth[k] < -RAIL) continue;
      hit = 1;
      const bristle = 0.45 + noise(py, base ? 3 : 9) * 0.75; // streaks along the stroke
      cover[k] = Math.min(1, cover[k] + load * bristle);
    }
    if (base && !this.onBoard(x, y, 9)) this.spill += step;
    if (hit) { this.dirty = true; this.brushDist += step; this.brushWild += step * wild; }
    return hit;
  }

  /** Share of the current coat that is laid down. */
  get covered(): number {
    if (!this.coat) return 0;
    const base = this.coat === 'base', cover = base ? this.baseCover : this.inkCover;
    let n = 0;
    for (let i = 0; i < cover.length; i++) if (cover[i] >= 0.55 && this.depth[i] > 0 && (base || this.mask[i] === 1)) n++;
    return Math.min(1, n / (base ? this.area : this.decalArea) / 0.96);
  }

  /** Touch in the last specks once a coat counts as finished. */
  fillCoat(): void {
    const base = this.coat === 'base', cover = base ? this.baseCover : this.inkCover;
    for (let i = 0; i < cover.length; i++) if (this.depth[i] > -6 && (base || this.mask[i] === 1)) cover[i] = Math.max(cover[i], 0.85);
    this.dirty = true;
  }

  /** Paint outside the tape, as a share of the decal. */
  get mess(): number {
    let n = 0;
    for (let i = 0; i < this.inkCover.length; i++) if (this.inkCover[i] >= 0.45 && this.depth[i] > 0 && this.mask[i] === 0) n++;
    return n / this.decalArea;
  }

  /** Judge the coat that is on the board now. */
  coatScore(): number {
    const rushed = this.brushDist ? Math.min(30, (this.brushWild / this.brushDist) * 70) : 0; // streaks
    const laid = 100 * clamp01(this.covered / 0.985);
    if (this.coat === 'base') return Math.max(0, laid - rushed - Math.min(35, Math.max(0, this.spill - PAINT.spillGrace) / 5));
    return Math.max(0, laid - rushed - Math.min(60, this.mess * 240));
  }

  peelTape(): void { this.taped = false; this.wet = false; this.dirty = true; }

  // ------------------------------------------------------------------ stage 3: polish

  /** Buff around a point. `q` is how circular the rubbing is, 0-1. */
  polish(x: number, y: number, step: number, q: number): number {
    const R = POLISH.reach, cx = Math.round(x + CX), cy = Math.round(y + CY);
    if (!this.onBoard(x, y, 10)) return 0;
    const rate = step * POLISH.perPx * (POLISH.lazy + (1 - POLISH.lazy) * q);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const px = cx + i, py = cy + j, d2 = i * i + j * j;
      if (d2 > R * R || px < 0 || py < 0 || px >= BW || py >= BH) continue;
      const k = py * BW + px;
      this.gloss[k] = Math.min(1, this.gloss[k] + rate * (1.15 - 0.75 * (d2 / (R * R))));
    }
    this.steady += q * step; this.rubbed += step;
    this.dirty = true;
    return 1;
  }

  get shine(): number {
    let n = 0;
    for (let i = 0; i < this.gloss.length; i++) if (this.depth[i] > 0) n += Math.min(1, this.gloss[i] / 0.9);
    return this.shape ? Math.min(1, n / this.area / 0.99) : 0;
  }
  get steadiness(): number { return this.rubbed ? this.steady / this.rubbed : 0; }
  polishScore(): number { return Math.round(100 * clamp01(this.shine / 0.985) * (0.35 + 0.65 * clamp01(this.steadiness / 0.95))); }

  // ------------------------------------------------------------------ painting the texture

  /** Repaint if anything changed. `sweep` (0-1) runs a glint from tail to nose. */
  render(sweep = -1): void {
    if (!this.dirty && sweep < 0) return;
    this.dirty = false;
    const P = this.px, S = this.solid;
    P.fill(0);
    if (!this.shape) { this.flush(); return; }
    const ink = pack([28, 34, 56]);
    for (let i = 0; i < S.length; i++) {
      const s = this.seg[i];
      const off = (1 - this.work[s]) * this.jag[s] - this.dent[s];
      S[i] = this.depth[i] > -off ? 1 : 0;
    }
    const base = this.baseRamp, deco = this.inkRamp, bare = this.bareRamp;
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      const i = y * BW + x;
      if (!S[i]) {
        // The near rail: the board has some thickness under its lower edge.
        let up = 0;
        for (let k = 1; k <= RAIL; k++) if (y >= k && S[i - k * BW]) { up = k; break; }
        if (up) {
          const j = i - up * BW;
          const r = base && this.baseCover[j] > 0.5 ? base : bare;
          P[i] = up === RAIL ? ink : r[up <= 2 ? 1 : 0];
        } else if ((x + 1 < BW && S[i + 1]) || (x > 0 && S[i - 1]) || (y + 1 < BH && S[i + BW])) P[i] = ink;
        continue;
      }
      const b = bayer(x, y), n = NOISE[i], d = this.depth[i], w = this.work[this.seg[i]], rough = 1 - w;
      // Form: the far edge catches the window, the near edge rolls away from it.
      const roll = Math.max(0, 1 - Math.max(0, d) / 11);
      let k = 4 - this.ny[i] * roll * 2.3;
      let r = bare;
      const bc = this.baseCover[i];
      if (base && bc > 0.12 + b * 0.42) {
        r = base;
        if (bc < 0.75 && n > 0.55) k -= 0.7; // thin, streaky coat
        k += (BRISTLE[y] - 0.5) * 0.7 * (1 - this.gloss[i]); // bristle marks, buffed out by the wax
      } else {
        // Raw foam: planer ridges and pits that fade as the edge nearby is sanded.
        if (rough > 0.02) {
          const ridge = Math.sin((x * 0.9 + y * 0.35 + noise(Math.floor(x / 9), 2) * 5) * 0.55);
          k -= rough * (1.1 + (ridge > 0.35 ? 1.1 : 0) + (n > 0.86 ? 1.3 : 0));
          if (d < 0) k -= 0.8;
        } else if (n > 0.985) k -= 0.5;
        if (base) k -= 0.15;
      }
      if (this.dent[this.seg[i]] > 1 && d < 7) k -= 1.4;
      const ic = this.inkCover[i], tape = this.taped && this.mask[i] === 2, show = this.mask[i] === 1 || (this.mask[i] === 0 && d > 0);
      if (deco && ic > 0.12 + b * 0.42 && (show || tape)) { r = deco; if (ic < 0.7 && n > 0.6) k -= 0.6; }
      if (tape && r !== deco) {
        const edge = (x + y * 2) % 23 < 1 ? -0.6 : 0;
        P[i] = pack(tone(0x8ec3d8, edge + (n > 0.9 ? 0.15 : 0) - Math.max(0, this.ny[i] * roll) * 0.35));
        continue;
      }
      if (this.taped && this.mask[i] === 1 && r !== deco && (x + y) % 6 < 2) k += 1.1; // "paint here" hatching
      // Shine: a long window reflection along the far side, a soft return light by the near rail.
      const g = this.gloss[i];
      if (g > 0.08 + b * 0.62) {
        const v = this.rail[i], u = this.u[i];
        k += 0.25;
        if (v > -0.64 && v < -0.36 && u > 0.05 && u < 0.955) k = v < -0.56 || v > -0.43 ? 6.4 : 7.9;
        else if (v > -0.27 && v < -0.2 && u > 0.14 && u < 0.86) k = 6;
        else if (v > 0.62 && v < 0.76) k += 1.2;
        if (sweep >= 0) { const s = Math.abs(u - sweep + v * 0.05); if (s < 0.035) k += 3; else if (s < 0.06 && b < 0.5) k += 1.5; }
      } else if (base && !this.wet) k += b < 0.3 ? 0.35 : 0; // dry, chalky paint
      const lo = Math.floor(k), t = k - lo;
      P[i] = r[Math.max(0, Math.min(8, t > b ? lo + 1 : lo))];
    }
    if (this.fins) this.paintFins();
    this.flush();
  }

  private flush(): void { this.tex.getContext().putImageData(this.img, 0, 0); this.tex.refresh(); }

  /** Smoked-glass blades standing up from the tail. */
  private paintFins(): void {
    const dark = pack([INK >> 16, (INK >> 8) & 255, INK & 255]);
    for (const [fu, fv] of [...finSpots(this.shape!, this.fins!)].sort((a, b) => a[1] - b[1])) {
      const x0 = Math.round(CX + (fu - 0.5) * this.len), y0 = Math.round(CY + fv * this.half * 0.95);
      const H = 13, W = 17;
      for (let k = 0; k < 4; k++) for (let x = -W / 2 + 2; x < W / 2 + 4; x++) { // contact shadow
        const i = (y0 + 1 + k) * BW + Math.round(x0 + x - k);
        if (this.solid[i] && (k < 2 || (x + k) % 2 < 1)) this.px[i] = this.shade(this.px[i], 0.72);
      }
      for (let h = -1; h <= H; h++) {
        const f = Math.max(0, h) / H;
        const back = -W / 2 - 7 * f ** 1.3, front = W / 2 - (W + 4) * f ** 0.8;
        const a = Math.round(x0 + back), b = Math.round(x0 + Math.max(back + 2, front));
        for (let x = a - 1; x <= b + 1; x++) {
          const i = (y0 - h) * BW + x;
          if (i < 0 || i >= this.px.length) continue;
          const edge = h === -1 || h === H || x < a || x > b;
          this.px[i] = edge ? dark : x >= b - 1 ? pack([176, 196, 214]) : f > 0.5 ? pack([92, 108, 142]) : pack([70, 82, 116]);
        }
      }
    }
  }

  private shade(c: number, f: number): number {
    return pack([Math.round((c & 255) * f), Math.round(((c >> 8) & 255) * f), Math.round(((c >> 16) & 255) * f)], c >>> 24);
  }

  /** A random glossy point on the board, for sparkles. */
  glint(): { x: number; y: number } | null {
    for (let n = 0; n < 12; n++) {
      const i = Math.floor(Math.random() * this.gloss.length);
      if (this.depth[i] > 3 && this.gloss[i] > 0.75) return { x: (i % BW) - CX, y: Math.floor(i / BW) - CY };
    }
    return null;
  }
}
