// The truck on the paint studio's floor: a PaintLayer over the truck's own picture, with rust that sanding clears.
// Everything here is measured in screen pixels from the middle of the picture, so tools feel as they do on a surfboard.
import type { PatternId } from '../../config/surfboardData';
import { DECAL_R, MIN_BRUSH_R, STUDIO_ZOOM as Z, TRUCK_PIC, type DecalId } from '../../config/truckStudioData';
import type { GameState } from '../../state/GameState';
import { factoryColor, packLook, PAINTABLE, pictureOf, saveable, type TruckLook, type TruckPicture } from '../../systems/TruckLook';
import { hexOf, inkOf, PaintLayer, type Ink } from './paintLayer';
import { inDecalShape, inPattern, STAMP_R } from './patterns';

const { w: W, h: H } = TRUCK_PIC;
/** What the tag of a color says when it was loaded from a save: painted, by a tin nobody remembers. */
const OLD_PAINT = 255;

export class TruckPaint {
  readonly layer: PaintLayer;
  private saved: string;

  constructor(look: TruckLook | null) {
    const from = pictureOf(look);
    this.layer = new PaintLayer({ w: W, h: H, ox: W / 2, oy: H / 2, inside: PAINTABLE, bare: factoryColor, wear: from.wear });
    for (let i = 0; i < W * H; i++) if (from.colors[i] !== factoryColor(i)) this.layer.paint[i] = inkOf(from.colors[i], OLD_PAINT);
    this.saved = this.now();
  }

  begin(ink: Ink): void { this.layer.begin(ink); }
  drag(ax: number, ay: number, bx: number, by: number, r: number): void { this.layer.drag(ax / Z, ay / Z, bx / Z, by / Z, Math.max(MIN_BRUSH_R, r / Z)); }
  /** `n` specks at the Surfboard Shop's rate. There are fewer pixels to cover here, so fewer of them fall. */
  mist(ax: number, ay: number, bx: number, by: number, r: number, n: number): void {
    const few = n / (Z * Z), whole = Math.floor(few) + (Math.random() < few % 1 ? 1 : 0);
    this.layer.mist(ax / Z, ay / Z, bx / Z, by / Z, r / Z, whole);
  }
  decal(id: DecalId, x: number, y: number): void { this.layer.stamp(x / Z, y / Z, DECAL_R, (dx, dy) => decalInks(id, dx, dy)); }
  pattern(id: PatternId, ink: Ink): void { this.layer.coat(ink, (x, y) => inPattern(id, x * Z, y * Z, W * Z, (H * Z) / 2)); }
  /** Back to factory paint. Rust stays where it was. */
  clear(): void { if (this.layer.painted) this.pattern('fill', { paint: -1, opacity: 1 }); }
  /** Sand every worn spot at once. */
  restoreAll(): void { if (this.layer.worn) this.pattern('fill', { paint: -1, opacity: 1, sand: true }); }

  /** Is this point on something that takes paint? */
  over(x: number, y: number): boolean {
    const px = Math.floor(x / Z + W / 2), py = Math.floor(y / Z + H / 2);
    return px >= 0 && py >= 0 && px < W && py < H && PAINTABLE[py * W + px] === 1;
  }

  get picture(): TruckPicture { return { colors: this.layer.paint.map((c) => saveable(hexOf(c))), wear: this.layer.wear }; }
  private now(): string { const l = packLook(this.picture); return l.art + l.wear; }
  /** Would leaving now lose anything? */
  get changed(): boolean { return this.now() !== this.saved; }
  /** Keep this look. Nothing else in the run changes. */
  save(s: Pick<GameState, 'truckLook'>): void { s.truckLook = packLook(this.picture); this.saved = this.now(); }
}

/** Is this picture pixel, measured from the middle of a decal, inked? */
export const decalInks = (id: DecalId, dx: number, dy: number): boolean => inDecalShape(id, (dx * STAMP_R) / DECAL_R, (dy * STAMP_R) / DECAL_R);
