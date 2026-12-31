// A boat's hull side or its flag under the brush: a PaintLayer over whatever shows where nobody has painted. Strokes are
// measured in the picture's own pixels from its origin, and tool sizes in screen pixels, `zoom` of them to one of those.
import { FLAG_CLOTH, FLAG_PIC, HULL_PIC } from '../../config/boatCosmeticsData';
import type { PatternId } from '../../config/surfboardData';
import { MIN_BRUSH_R, STUDIO_ZOOM, type DecalId } from '../../config/truckStudioData';
import { flagLivery, hullLivery } from '../../systems/BoatMatch';
import { packPixels, saveableColor, unpackPixels, type PaintPixels, type PicSize } from '../../systems/BoatPaint';
import { BOAT_MODELS, hullTones } from '../boat/boatModels';
import { hexOf, inkOf, PaintLayer, type Ink } from './paintLayer';
import { inDecalShape, inPattern, STAMP_R } from './patterns';

/** What the tag of a color says when it was loaded from a save: painted, by a tin nobody remembers. */
const OLD_PAINT = 255;

interface Spec {
  size: PicSize; ox: number; oy: number;
  inside: Uint8Array;
  /** The middle of the picture and its reach, for patterns. */
  mid: { x: number; y: number }; len: number; half: number;
  /** Radius of a decal, in picture pixels. */
  decalR: number;
  zoom: number;
  livery(paints: number[]): (x: number, y: number) => number;
}

export class BoatPaint {
  layer!: PaintLayer;
  private saved: string | null;

  constructor(readonly spec: Spec, private under: PaintPixels, art: string | null) {
    this.fill(unpackPixels(art, spec.size));
    this.saved = this.art;
  }

  static hull(level: number, under: PaintPixels, art: string | null, zoom: number): BoatPaint {
    const m = BOAT_MODELS[level - 1], inside = hullTones(level).map((t) => (t ? 1 : 0)), mid = Math.round((m.x0 + m.x1) / 2);
    const rows = Array.from({ length: HULL_PIC.h }, (_, r) => r - HULL_PIC.h).filter((y) => inside[(y + HULL_PIC.h) * HULL_PIC.w + mid + HULL_PIC.w / 2] || inside[(y + HULL_PIC.h) * HULL_PIC.w + mid + 2 + HULL_PIC.w / 2]);
    const top = rows[0], foot = rows[rows.length - 1], tall = foot - top + 1;
    return new BoatPaint({
      size: HULL_PIC, ox: HULL_PIC.w / 2, oy: HULL_PIC.h, inside, mid: { x: (m.x0 + m.x1 + 1) / 2, y: top + tall / 2 }, len: m.x1 - m.x0 + 1, half: tall / 2,
      decalR: Math.max(4.5, tall / 2 + 0.5), zoom, livery: (p) => hullLivery(p, { bow: m.x1, foot, rows: tall }),
    }, under, art);
  }
  static flag(art: string | null, zoom: number): BoatPaint {
    const n = FLAG_PIC.w * FLAG_PIC.h;
    return new BoatPaint({
      size: FLAG_PIC, ox: FLAG_PIC.w / 2, oy: FLAG_PIC.h / 2, inside: new Uint8Array(n).fill(1), mid: { x: 0, y: 0 }, len: FLAG_PIC.w, half: FLAG_PIC.h / 2, decalR: 7, zoom, livery: flagLivery,
    }, new Int32Array(n).fill(saveableColor(FLAG_CLOTH)), art);
  }

  private fill(px: PaintPixels | null): void {
    const { size: { w, h }, ox, oy, inside } = this.spec;
    this.layer = new PaintLayer({ w, h, ox, oy, inside, bare: (i) => this.under[i] });
    px?.forEach((c, i) => { if (c >= 0 && inside[i]) this.layer.paint[i] = inkOf(c, OLD_PAINT); });
  }
  /** A new coat or decal under the paint. Strokes stay where they are, but can't be undone past this point. */
  setUnder(under: PaintPixels): void {
    if (under.every((c, i) => c === this.under[i])) return;
    const px = this.pixels;
    this.under = under;
    this.fill(px);
  }

  begin(ink: Ink): void { this.layer.begin(ink); }
  drag(ax: number, ay: number, bx: number, by: number, r: number): void { this.layer.drag(ax, ay, bx, by, Math.max(MIN_BRUSH_R, r / this.spec.zoom)); }
  /** `n` specks at the Surfboard Shop's rate. There are fewer pixels to cover here, so fewer of them fall. */
  mist(ax: number, ay: number, bx: number, by: number, r: number, n: number): void {
    const few = n / this.spec.zoom ** 2, whole = Math.floor(few) + (Math.random() < few % 1 ? 1 : 0);
    this.layer.mist(ax, ay, bx, by, r / this.spec.zoom, whole);
  }
  decal(id: DecalId, x: number, y: number): void { this.layer.stamp(x, y, Math.ceil(this.spec.decalR), (dx, dy) => this.inks(id, dx, dy)); }
  /** Is this picture pixel, measured from the middle of a decal, inked? */
  inks(id: DecalId, dx: number, dy: number): boolean { const k = STAMP_R / this.spec.decalR; return inDecalShape(id, dx * k, dy * k); }
  pattern(id: PatternId, ink: Ink): void {
    const { mid, len, half } = this.spec, k = STUDIO_ZOOM; // a pattern is as fine here as on the truck
    this.layer.coat(ink, (x, y) => inPattern(id, (x - mid.x) * k, (y - mid.y) * k, len * k, half * k));
  }
  /** Back to the coat and decal, or to plain cloth. */
  clear(): void { if (this.painted) this.pattern('fill', { paint: -1, opacity: 1 }); }
  match(paints: number[]): void { this.layer.mural(this.spec.livery(paints)); }

  /** Is this point on something that takes paint? */
  over(x: number, y: number): boolean {
    const { size: { w, h }, ox, oy, inside } = this.spec, px = Math.floor(x + ox), py = Math.floor(y + oy);
    return px >= 0 && py >= 0 && px < w && py < h && inside[py * w + px] === 1;
  }

  get pixels(): PaintPixels {
    const { inside } = this.spec;
    return Int32Array.from(this.layer.paint, (c, i) => (inside[i] && (c >>> 24 > 0 || hexOf(c) !== this.under[i]) ? saveableColor(hexOf(c)) : -1));
  }
  /** The color this pixel shows, paint or not. */
  shown(i: number): number { return hexOf(this.layer.paint[i]); }
  get painted(): boolean { return this.pixels.some((c) => c >= 0); }
  /** As the save keeps it: null when nothing is painted. */
  get art(): string | null { return packPixels(this.pixels); }
  /** Would leaving now lose anything? */
  get changed(): boolean { return this.art !== this.saved; }
  /** What to put in the save. From here on it counts as saved. */
  keep(): string | null { return (this.saved = this.art); }
}
