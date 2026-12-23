// The big board on the shaping stands: one canvas texture at world-pixel resolution that you paint on.
// The paint is a plain picture in board pixels (color over foam, plus which tin each pixel last came from),
// so it stays put when the shape changes, undo is a copy, and the finished board is a small snapshot of it.
import Phaser from 'phaser';
import { COLOR_SEEN, PAINTS, SPRAY, UNDO_STEPS, type FinId, type PatternId, type ShapeId, type StampId } from '../../config/surfboardData';
import type { SurfboardDesign } from '../../state/GameState';
import { bayer } from '../art';
import { ART_COLS, ART_ROWS, FOAM, INK, NOTCH, encodeBoardArt, finSpots, halfWidth, insideBoard, shapeOf } from './boardArt';
import { STAMP_R, inPattern, inStamp } from './patterns';

const BW = 344, BH = 96, N = BW * BH; // texture size
const CX = BW / 2, CY = 44; // board centre in the texture
const RAIL = 5; // visible thickness under the near edge

const pack = (r: number, g: number, b: number, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
const inkOf = (hex: number, tag: number) => pack((hex >> 16) & 255, (hex >> 8) & 255, hex & 255, tag);
/** Light on the board, dark to light; 4 leaves the paint as it is. */
const LIGHT = [-0.52, -0.38, -0.24, -0.11, 0, 0.14, 0.32, 0.6, 0.9];
const EMPTY = -1, OUTLINE = -2;

export interface Ink { /** Index into PAINTS, or -1 to go back to bare foam. */ paint: number; /** 0-1 */ opacity: number; }

export class WorkBoard {
  readonly image: Phaser.GameObjects.Image;
  shape: ShapeId = 'shortboard';
  fins: FinId = 'thruster';
  private len = 0;
  private half = 0;
  /** RGB of the paint over the foam; the top byte is 1 + its index in PAINTS, or 0 for bare foam. */
  private paint = new Uint32Array(N).fill(inkOf(FOAM, 0));
  // The stroke in progress. Paint is always `before` with the ink laid over it by `cover`, so a see-through
  // stroke never darkens where it crosses itself.
  private before = new Uint32Array(N);
  private cover = new Float32Array(N);
  private ink: Ink = { paint: 0, opacity: 1 };
  private live = false;
  landed = false; // this stroke touched the board
  private undos: Uint32Array[] = [];
  // Geometry per pixel
  private inside = new Uint8Array(N);
  private from = new Int32Array(N); // the pixel whose paint shows here, or EMPTY / OUTLINE
  private matte = new Uint8Array(N); // index into LIGHT
  private gloss = new Uint8Array(N);
  private ghost = false;
  private dirty = true;
  private tex: Phaser.Textures.CanvasTexture;
  private img: ImageData;
  private px: Uint32Array;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    if (scene.textures.exists('surf-work')) scene.textures.remove('surf-work');
    this.tex = scene.textures.createCanvas('surf-work', BW, BH)!;
    this.img = this.tex.getContext().createImageData(BW, BH);
    this.px = new Uint32Array(this.img.data.buffer);
    this.image = scene.add.image(x - CX, y - CY, 'surf-work').setOrigin(0);
    this.setShape(this.shape);
  }

  /** World to board pixels (origin at the board's centre, nose to the right). */
  local(wx: number, wy: number): { x: number; y: number } { return { x: wx - this.image.x - CX, y: wy - this.image.y - CY }; }
  world(x: number, y: number): { x: number; y: number } { return { x: x + this.image.x + CX, y: y + this.image.y + CY }; }

  /** Is this world point on the board? */
  over(p: { x: number; y: number }): boolean { const l = this.local(p.x, p.y); return insideBoard(this.shape, l.x / this.len + 0.5, l.y / this.half); }

  // ------------------------------------------------------------------ shape

  setFins(f: FinId): void { this.fins = f; this.dirty = true; }
  /** Draw the fins as outlines, so the paint around the tail can be seen while working there. */
  ghostFins(on: boolean): void { if (on !== this.ghost) { this.ghost = on; this.dirty = true; } }

  setShape(shape: ShapeId): void {
    this.shape = shape;
    const { len, half } = shapeOf(shape);
    this.len = len; this.half = half;
    // One lap of the outline, to measure how far each pixel is from the edge.
    const edge: { x: number; y: number }[] = [];
    for (const side of [-1, 1]) for (let i = 0; i <= len; i++) edge.push({ x: i - len / 2, y: side * halfWidth(shape, i / len) * half });
    const tail = halfWidth(shape, 0) * half;
    for (let y = -tail; y < tail; y++) edge.push({ x: -len / 2 + (shape === 'fish' ? Math.max(0, NOTCH * len * (1 - Math.abs(y) / (0.42 * half))) : 0), y });
    for (let py = 0; py < BH; py++) for (let px = 0; px < BW; px++) {
      const x = px + 0.5 - CX, y = py + 0.5 - CY, i = py * BW + px, u = x / len + 0.5, v = y / half;
      this.inside[i] = insideBoard(shape, u, v) ? 1 : 0;
      if (!this.inside[i]) continue;
      let best = 1e9, ny = 0;
      for (const e of edge) { const d = (e.x - x) ** 2 + (e.y - y) ** 2; if (d < best) { best = d; ny = e.y - y; } }
      // Form: the far edge catches the window, the near edge rolls away from it.
      const d = Math.sqrt(best), roll = Math.max(0, 1 - d / 11), k = 4 - (d > 0.5 ? ny / d : Math.sign(y)) * roll * 2.3, b = bayer(px, py);
      // Clear coat: a long window reflection along the far side, a soft return light by the near rail.
      const rail = v / Math.max(0.25, halfWidth(shape, u));
      let g = k + 0.2;
      if (rail > -0.64 && rail < -0.4 && u > 0.05 && u < 0.955) g = rail < -0.57 || rail > -0.46 ? 5.6 : 7;
      else if (rail > 0.62 && rail < 0.76) g += 1;
      const level = (n: number) => Math.max(0, Math.min(8, Math.floor(n) + (n - Math.floor(n) > b ? 1 : 0)));
      this.matte[i] = level(k); this.gloss[i] = level(g);
    }
    const IN = this.inside;
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      const i = y * BW + x;
      if (IN[i]) { this.from[i] = i; continue; }
      this.from[i] = EMPTY;
      // The near rail: the board has some thickness under its lower edge.
      let up = 0;
      for (let k = 1; k <= RAIL && !up; k++) if (y >= k && IN[i - k * BW]) up = k;
      if (up && up < RAIL) { this.from[i] = i - up * BW; this.matte[i] = this.gloss[i] = up <= 2 ? 1 : 0; } else if (up || (x + 1 < BW && IN[i + 1]) || (x > 0 && IN[i - 1]) || (y + 1 < BH && IN[i + BW])) this.from[i] = OUTLINE;
    }
    this.dirty = true;
  }

  // ------------------------------------------------------------------ painting

  /** Start a stroke. Everything until the next begin() is one layer of ink and one undo step. */
  begin(ink: Ink): void {
    if (this.live && !this.landed) this.paint.set(this.before); // that one missed the board
    this.ink = ink;
    this.before.set(this.paint);
    this.cover.fill(0);
    this.live = true; this.landed = false;
  }

  private lay(i: number, amount: number): void {
    const c = Math.min(1, this.cover[i] + amount);
    if (c <= this.cover[i]) return;
    this.cover[i] = c;
    if (!this.landed && this.inside[i]) {
      this.landed = true;
      this.undos.push(this.before.slice());
      if (this.undos.length > UNDO_STEPS) this.undos.shift();
    }
    const from = this.before[i], a = c * this.ink.opacity, bare = this.ink.paint < 0;
    const to = bare ? FOAM : parseInt(PAINTS[this.ink.paint].hex.slice(1), 16);
    const mix = (p: number, q: number) => Math.round(p + (q - p) * a);
    const tag = bare ? (a >= 0.5 ? 0 : from >>> 24) : a >= 0.2 ? this.ink.paint + 1 : from >>> 24;
    this.paint[i] = pack(mix(from & 255, (to >> 16) & 255), mix((from >> 8) & 255, (to >> 8) & 255), mix((from >> 16) & 255, to & 255), tag);
    this.dirty = true;
  }

  /** Visit the texture pixels in a box of board coordinates. */
  private each(x0: number, y0: number, x1: number, y1: number, fn: (i: number, x: number, y: number) => void): void {
    for (let py = Math.max(0, Math.floor(y0 + CY)); py <= Math.min(BH - 1, Math.ceil(y1 + CY)); py++)
      for (let px = Math.max(0, Math.floor(x0 + CX)); px <= Math.min(BW - 1, Math.ceil(x1 + CX)); px++) fn(py * BW + px, px + 0.5 - CX, py + 0.5 - CY);
  }

  /** Drag a round brush from a to b (the same point makes a dab). */
  drag(ax: number, ay: number, bx: number, by: number, r: number): void {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    this.each(Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r, (i, x, y) => {
      const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
      if ((x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2 <= r * r) this.lay(i, 1);
    });
  }

  /** Mist `n` specks along a to b. They pile up the longer the can stays. */
  mist(ax: number, ay: number, bx: number, by: number, r: number, n: number): void {
    for (let k = 0; k < n; k++) {
      const t = Math.random(), a = Math.random() * Math.PI * 2, d = r * Math.random() ** 0.75;
      const px = Math.floor(ax + (bx - ax) * t + Math.cos(a) * d + CX), py = Math.floor(ay + (by - ay) * t + Math.sin(a) * d + CY);
      if (px >= 0 && py >= 0 && px < BW && py < BH) this.lay(py * BW + px, SPRAY.load);
    }
  }

  stamp(id: StampId, x: number, y: number): void {
    const mx = Math.floor(x), my = Math.floor(y);
    this.each(mx - STAMP_R, my - STAMP_R, mx + STAMP_R, my + STAMP_R, (i, px, py) => { if (inStamp(id, px - mx, py - my)) this.lay(i, 1); });
  }

  /** Cover the whole board with a pattern, as one stroke. */
  pattern(id: PatternId, ink: Ink): void {
    this.begin(ink);
    this.each(-CX, -CY, CX, BH - CY, (i, x, y) => { if (inPattern(id, x, y, this.len, this.half)) this.lay(i, 1); });
  }

  /** Back to bare foam. Can be undone. */
  clear(): void {
    if (!this.painted) return;
    this.pattern('fill', { paint: -1, opacity: 1 });
  }

  get canUndo(): boolean { return this.undos.length > 0; }
  undo(): void {
    const last = this.undos.pop();
    if (!last) return;
    this.paint.set(last);
    this.live = false; this.dirty = true;
  }

  /** Is anything other than bare foam showing? */
  get painted(): boolean { return this.paint.some((c, i) => c >>> 24 > 0 && this.inside[i] === 1); }
  /** Is this paint still visible somewhere on the board? */
  shows(paint: number): boolean {
    let n = 0;
    for (let i = 0; i < N && n < COLOR_SEEN; i++) if (this.paint[i] >>> 24 === paint + 1 && this.inside[i]) n++;
    return n >= COLOR_SEEN;
  }

  // ------------------------------------------------------------------ the finished board

  /** The board as it is saved. The two most used paints stand in if the snapshot is ever unreadable. */
  design(): SurfboardDesign {
    const used = new Array<number>(PAINTS.length + 1).fill(0);
    for (let i = 0; i < N; i++) if (this.inside[i]) used[this.paint[i] >>> 24]++;
    const hex = used.map((n, tag) => ({ n, hex: tag ? PAINTS[tag - 1].hex : `#${FOAM.toString(16)}` })).sort((a, b) => b.n - a.n);
    return {
      shape: this.shape, fins: this.fins, decal: 'stripe', baseColor: hex[0].hex, stripeColor: hex[hex[1].n ? 1 : 0].hex,
      art: encodeBoardArt((u, v) => this.average(u, v)),
    };
  }

  /** The paint under one cell of the snapshot. Cells off the board borrow from the nearest edge. */
  private average(u: number, v: number): number {
    const w = this.len / ART_ROWS / 2, h = this.half / ART_COLS;
    for (let k = 0; k <= 1; k += 0.03) { // step toward the middle of the board until there is paint
      const x = (u + (0.3 - u) * k - 0.5) * this.len, y = v * (1 - k) * this.half;
      let n = 0, r = 0, g = 0, b = 0;
      this.each(x - w, y - h, x + w - 1, y + h - 1, (i) => { if (this.inside[i]) { const c = this.paint[i]; n++; r += c & 255; g += (c >> 8) & 255; b += (c >> 16) & 255; } });
      if (n) return (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n);
    }
    return FOAM;
  }

  // ------------------------------------------------------------------ drawing the texture

  /** Repaint if anything changed. `coat` runs the clear coat from tail (0) to nose (1). */
  render(coat = 0): void {
    if (!this.dirty && (coat <= 0 || coat > 1.3)) return;
    this.dirty = false;
    const P = this.px, outline = inkOf(INK, 255);
    for (let i = 0; i < N; i++) {
      const s = this.from[i];
      if (s < 0) { P[i] = s === EMPTY ? 0 : outline; continue; }
      const u = ((i % BW) - CX) / this.len + 0.5;
      let k = LIGHT[u < coat ? this.gloss[i] : this.matte[i]];
      if (coat > 0 && Math.abs(u - coat) < 0.03) k = Math.max(k, 0.6); // the glint riding ahead of the coat
      const c = this.paint[s], t = Math.abs(k), dark = k < 0;
      const mix = (p: number, q: number) => Math.round(p + (q - p) * t);
      P[i] = pack(mix(c & 255, dark ? 30 : 255), mix((c >> 8) & 255, dark ? 34 : 250), mix((c >> 16) & 255, dark ? 84 : 226));
    }
    this.paintFins();
    this.tex.getContext().putImageData(this.img, 0, 0);
    this.tex.refresh();
  }

  /** Smoked-glass blades standing up from the tail. */
  private paintFins(): void {
    const dark = inkOf(INK, 255);
    for (const [fu, fv] of [...finSpots(this.shape, this.fins)].sort((a, b) => a[1] - b[1])) {
      const x0 = Math.round(CX + (fu - 0.5) * this.len), y0 = Math.round(CY + fv * this.half * 0.95);
      const H = 13, W = 17;
      if (!this.ghost) for (let k = 0; k < 4; k++) for (let x = -W / 2 + 2; x < W / 2 + 4; x++) { // contact shadow
        const i = (y0 + 1 + k) * BW + Math.round(x0 + x - k);
        if (this.inside[i] && (k < 2 || (x + k) % 2 < 1)) { const c = this.px[i]; this.px[i] = pack((c & 255) * 0.72, ((c >> 8) & 255) * 0.72, ((c >> 16) & 255) * 0.72); }
      }
      for (let h = -1; h <= H; h++) {
        const f = Math.max(0, h) / H;
        const back = -W / 2 - 7 * f ** 1.3, front = W / 2 - (W + 4) * f ** 0.8;
        const a = Math.round(x0 + back), b = Math.round(x0 + Math.max(back + 2, front));
        for (let x = a - 1; x <= b + 1; x++) {
          const i = (y0 - h) * BW + x;
          if (i < 0 || i >= N) continue;
          const edge = h === -1 || h === H || x < a || x > b;
          if (!edge && this.ghost) continue;
          this.px[i] = edge ? dark : x >= b - 1 ? pack(176, 196, 214) : f > 0.5 ? pack(92, 108, 142) : pack(70, 82, 116);
        }
      }
    }
  }

  /** A random spot on the board in world px, for sparkles. */
  spot(): { x: number; y: number } {
    let i = 0;
    do i = Math.floor(Math.random() * N); while (!this.inside[i]);
    return this.world((i % BW) - CX, Math.floor(i / BW) - CY);
  }
}
