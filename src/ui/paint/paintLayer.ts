// The painting rules both studios share: ink laid over a picture stroke by stroke, with undo. It knows nothing about
// surfboards or trucks: each one says which pixels are its surface and what bare looks like.
import { BRUSHES, COLOR_SEEN, PAINTS, SPRAY, UNDO_STEPS, type BrushId } from '../../config/surfboardData';

export interface Ink {
  /** Index into PAINTS, or -1 to go back to bare. */
  paint: number;
  /** 0-1 */
  opacity: number;
  /** Clear wear instead of laying paint. */
  sand?: boolean;
}
export interface Surface {
  w: number; h: number;
  /** The pixel that strokes call (0, 0). */
  ox: number; oy: number;
  /** 1 where the surface is. May change later, as when a board changes shape. */
  inside: Uint8Array;
  /** 0xRRGGBB of a pixel with nothing on it. */
  bare(i: number): number;
  /** Keep paint that lands off the surface, for a shape that may grow to cover it. */
  spill?: boolean;
  /** 1 where the paint underneath has worn. */
  wear?: Uint8Array;
}

/** A color with its tag on top: 1 + the index in PAINTS, or 0 for bare. Red is the low byte, as in ImageData. */
export const pack = (r: number, g: number, b: number, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
export const inkOf = (hex: number, tag: number) => pack((hex >> 16) & 255, (hex >> 8) & 255, hex & 255, tag);
export const hexOf = (c: number) => ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255);
/** Radius of a brush in screen pixels. */
export const brushR = (id: BrushId): number => BRUSHES.find((b) => b.id === id)!.r;

export class PaintLayer {
  readonly paint: Uint32Array;
  readonly wear: Uint8Array;
  /** This stroke touched the surface. */
  landed = false;
  /** Something changed since the picture was last drawn. */
  dirty = true;
  /** How hard the brush is pressed, 0 to 1 of the ink's opacity. Each stroke starts at full. */
  flow = 1;
  // The stroke in progress. Paint is always `before` with the ink laid over it by `cover`, so a see-through
  // stroke never darkens where it crosses itself.
  private before: Uint32Array;
  private cover: Float32Array;
  private ink: Ink = { paint: 0, opacity: 1 };
  private live = false;
  private undos: { paint: Uint32Array; wear: Uint8Array }[] = [];

  constructor(private s: Surface) {
    const n = s.w * s.h;
    this.paint = Uint32Array.from({ length: n }, (_, i) => inkOf(s.bare(i), 0));
    this.wear = s.wear ?? new Uint8Array(n);
    this.before = new Uint32Array(n);
    this.cover = new Float32Array(n);
  }

  /** Start a stroke. Everything until the next begin() is one layer of ink and one undo step. */
  begin(ink: Ink): void {
    if (this.live && !this.landed) this.paint.set(this.before); // that one missed the surface
    this.ink = ink;
    this.before.set(this.paint);
    this.cover.fill(0);
    this.live = true; this.landed = false; this.flow = 1;
  }

  /** The stroke changed the surface: from here undo takes it back. */
  private land(): void {
    if (this.landed) return;
    this.landed = true;
    this.undos.push({ paint: this.before.slice(), wear: this.wear.slice() });
    if (this.undos.length > UNDO_STEPS) this.undos.shift();
  }

  private lay(i: number, amount: number): void {
    const on = this.s.inside[i] === 1;
    if (!on && !this.s.spill) return;
    if (this.ink.sand) {
      if (!on || !this.wear[i]) return;
      this.land();
      this.wear[i] = 0; this.dirty = true;
      return;
    }
    const c = Math.min(this.flow, this.cover[i] + amount);
    if (c <= this.cover[i]) return;
    this.cover[i] = c;
    if (on) this.land();
    const from = this.before[i], a = c * this.ink.opacity, bare = this.ink.paint < 0;
    const to = bare ? this.s.bare(i) : parseInt(PAINTS[this.ink.paint].hex.slice(1), 16);
    const mix = (p: number, q: number) => Math.round(p + (q - p) * a);
    const tag = bare ? (a >= 0.5 ? 0 : from >>> 24) : a >= 0.2 ? this.ink.paint + 1 : from >>> 24;
    this.paint[i] = pack(mix(from & 255, (to >> 16) & 255), mix((from >> 8) & 255, (to >> 8) & 255), mix((from >> 16) & 255, to & 255), tag);
    this.dirty = true;
  }

  /** Visit the pixels in a box of stroke coordinates. */
  each(x0: number, y0: number, x1: number, y1: number, fn: (i: number, x: number, y: number) => void): void {
    const { w, h, ox, oy } = this.s;
    for (let py = Math.max(0, Math.floor(y0 + oy)); py <= Math.min(h - 1, Math.ceil(y1 + oy)); py++)
      for (let px = Math.max(0, Math.floor(x0 + ox)); px <= Math.min(w - 1, Math.ceil(x1 + ox)); px++) fn(py * w + px, px + 0.5 - ox, py + 0.5 - oy);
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
    const { w, h, ox, oy } = this.s;
    for (let k = 0; k < n; k++) {
      const t = Math.random(), a = Math.random() * Math.PI * 2, d = r * Math.random() ** 0.75;
      const px = Math.floor(ax + (bx - ax) * t + Math.cos(a) * d + ox), py = Math.floor(ay + (by - ay) * t + Math.sin(a) * d + oy);
      if (px >= 0 && py >= 0 && px < w && py < h) this.lay(py * w + px, SPRAY.load);
    }
  }

  /** Press a shape centred on a point. `inked` is asked in pixels from the middle. */
  stamp(x: number, y: number, r: number, inked: (dx: number, dy: number) => boolean): void {
    const mx = Math.floor(x), my = Math.floor(y);
    this.each(mx - r, my - r, mx + r, my + r, (i, px, py) => { if (inked(px - mx, py - my)) this.lay(i, 1); });
  }

  /** One stroke over the whole surface, wherever `inked` says so. */
  coat(ink: Ink, inked: (x: number, y: number) => boolean): void {
    this.begin(ink);
    this.each(-this.s.ox, -this.s.oy, this.s.w - this.s.ox, this.s.h - this.s.oy, (i, x, y) => { if (inked(x, y)) this.lay(i, 1); });
  }

  /** One stroke in many colors: `at` names the paint for each pixel. */
  mural(at: (x: number, y: number) => number): void {
    this.begin({ paint: 0, opacity: 1 });
    this.each(-this.s.ox, -this.s.oy, this.s.w - this.s.ox, this.s.h - this.s.oy, (i, x, y) => { this.ink = { paint: at(x, y), opacity: 1 }; this.lay(i, 1); });
  }

  get canUndo(): boolean { return this.undos.length > 0; }
  undo(): void {
    const last = this.undos.pop();
    if (!last) return;
    this.paint.set(last.paint); this.wear.set(last.wear);
    this.live = false; this.dirty = true;
  }

  /** Is anything other than bare showing? */
  get painted(): boolean { return this.paint.some((c, i) => c >>> 24 > 0 && this.s.inside[i] === 1); }
  /** Is any of the surface worn? */
  get worn(): boolean { return this.wear.some((v, i) => v === 1 && this.s.inside[i] === 1); }
  /** Is this paint still visible somewhere? */
  shows(paint: number): boolean {
    let n = 0;
    for (let i = 0; i < this.paint.length && n < COLOR_SEEN; i++) if (this.paint[i] >>> 24 === paint + 1 && this.s.inside[i]) n++;
    return n >= COLOR_SEEN;
  }
}
