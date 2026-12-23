// Beach Grill hardware per upgrade tier (state.grillLevel): where the slots sit and what the grill looks like.
//
//   Lv.1 Portable Camping Grill    1 slot   red tabletop firebox on wire legs, set on a hallabong crate
//   Lv.2 Backyard Kettle Grill     2 slots  round black kettle on legs and wheels, lid hangs off the side
//   Lv.3 Beachfront Charcoal Stn.  3 slots  the original long shack grill, drawn live with Graphics
//
// Tiers only change geometry and pixels, never heat or cooking. The coal bed comes from BeachShackArt: it lays
// coals 34 px either side of each slot between grateY + 12 and grateY + 18, so every body here leaves that
// window open and walls it in. Lv.1 and Lv.2 are baked once into textures; only the vents repaint per frame.
import Phaser from 'phaser';
import { PALETTE } from '../../config/gameConfig';
import type { GrillLevel } from '../../config/upgradeData';
import { bayer, css, rgb } from '../art';

export const GRATE_Y = 146;

export interface GrillLayout {
  slotX: readonly number[];
  left: number;
  right: number;
  /** Bamboo fan pivot (bottom of its handle). */
  fan: { x: number; y: number };
  flameX: readonly number[];
  /** Where ember bursts leap from when the coals are fanned. */
  emberX: readonly number[];
}

export const GRILL_LAYOUTS: Record<GrillLevel, GrillLayout> = {
  1: { slotX: [248], left: 202, right: 294, fan: { x: 322, y: 206 }, flameX: [221, 248, 275], emberX: [248] },
  2: { slotX: [209, 287], left: 167, right: 329, fan: { x: 356, y: 206 }, flameX: [183, 209, 235, 261, 287, 313], emberX: [287, 209] },
  3: {
    slotX: [166, 248, 330], left: 124, right: 372, fan: { x: 392, y: 206 },
    flameX: [140, 167, 194, 221, 248, 275, 302, 329, 356], emberX: [342, 272, 202],
  },
};

/** One tier's grill. Call `body` before the fish UI is drawn into `g`, and `lid` after it. */
export interface GrillTierArt {
  /** False when the closed lid is too round to cover the square slot frame and seat tab: leave them undrawn. */
  readonly lidCoversFrames: boolean;
  body(g: Phaser.GameObjects.Graphics, vent: number, lidClosed: boolean): void;
  /** `rattle` runs from its start value down to 0 while the closed lid shakes. */
  lid(g: Phaser.GameObjects.Graphics, vent: number, lidClosed: boolean, rattle: number): void;
}

export function makeGrillTierArt(scene: Phaser.Scene, level: GrillLevel): GrillTierArt {
  return level === 3 ? new StationArt() : new BakedGrillArt(scene, level);
}

function rattleOffset(rattle: number): { x: number; y: number } {
  if (rattle <= 0) return { x: 0, y: 0 };
  return { x: Math.round(Math.sin(rattle * 70) * 1.5), y: Math.sin(rattle * 55) > 0.4 ? -1 : 0 };
}

// ---------------------------------------------------------------- Lv.3, the original beach grill

class StationArt implements GrillTierArt {
  readonly lidCoversFrames = true;
  private L = GRILL_LAYOUTS[3];

  body(g: Phaser.GameObjects.Graphics, vent: number): void {
    const { left, right, slotX } = this.L;
    // Kettle body (basalt black). It starts below the coal bed so the charcoal glows through the gap.
    g.fillStyle(0x0c080c).fillRect(left + 6, GRATE_Y + 12, 4, 7).fillRect(right - 10, GRATE_Y + 12, 4, 7);
    g.fillStyle(0x1a161e).fillRect(left + 10, GRATE_Y + 18, right - left - 20, 36);
    g.fillStyle(0x3a3440).fillRect(left + 10, GRATE_Y + 18, right - left - 20, 2);
    g.fillStyle(0x100c12).fillRect(left + 10, GRATE_Y + 52, right - left - 20, 2);
    g.fillStyle(0x1a161e).fillRect(left + 20, GRATE_Y + 54, 4, 6).fillRect(right - 24, GRATE_Y + 54, 4, 6);
    // Air vents under each grate glow with the coals.
    for (const cx of slotX) for (let k = -1; k <= 1; k++) {
      g.fillStyle(0x08060a).fillRect(cx + k * 10 - 3, GRATE_Y + 31, 6, 4);
      g.fillStyle(vent, 0.9).fillRect(cx + k * 10 - 2, GRATE_Y + 32, 4, 2);
    }
    // Grate
    g.fillStyle(0x4a4352).fillRect(left, GRATE_Y + 8, right - left, 4);
    for (let x = left; x < right; x += 6) g.fillStyle(0x6a6372).fillRect(x, GRATE_Y + 8, 2, 4);
  }

  lid(g: Phaser.GameObjects.Graphics, _vent: number, lidClosed: boolean, rattle: number): void {
    if (lidClosed) {
      // Domed lid: hides fish and bars entirely. It rattles when you try to serve under it.
      const r = rattleOffset(rattle);
      const rx = r.x;
      const top = GRATE_Y - 28 + r.y;
      const left = this.L.left + rx, right = this.L.right + rx;
      g.fillStyle(0x141018).fillRect(left - 1, top - 1, right - left + 2, 40);
      g.fillStyle(PALETTE.tangerineDark).fillRect(left, top + 4, right - left, 34);
      g.fillStyle(PALETTE.tangerineDark).fillRect(left + 6, top, right - left - 12, 4);
      g.fillStyle(PALETTE.tangerine).fillRect(left + 6, top, right - left - 12, 2);
      g.fillStyle(0xffc070).fillRect(left + 10, top + 6, right - left - 20, 1);
      for (const cx0 of this.L.slotX) { const cx = cx0 + rx; g.fillStyle(0x141018).fillRect(cx - 6, top + 10, 12, 2).fillRect(cx - 6, top + 14, 12, 2); }
      g.fillStyle(0x141018).fillRect(232 + rx, top - 5, 32, 4);
      g.fillStyle(0x8a5a34).fillRect(234 + rx, top - 4, 28, 2);
    } else {
      const { left, right } = this.L;
      // Lid propped open at the back.
      g.fillStyle(0x141018).fillRect(left - 1, GRATE_Y - 30, right - left + 2, 5);
      g.fillStyle(PALETTE.tangerineDark).fillRect(left, GRATE_Y - 29, right - left, 3);
    }
  }
}

// ---------------------------------------------------------------- Lv.1 and Lv.2, baked pixel art

const INK = 0x0c080c;
const STEEL = { lo: 0x4a4352, mid: 0x7c7688, hi: 0xc4c0d0 };
const WOOD = { lo: 0x5a3820, mid: 0x8a5a34, hi: 0xc08a50 };
const RED = { deep: 0x6a1c18, lo: 0x96301f, mid: 0xc8442a, hi: 0xe8703c, spec: 0xffc08a };
const BLACK = { deep: 0x100c14, mid: 0x1a161e, hi: 0x342e40, gloss: 0x6a6480, spec: 0xd6d4ea };

// Textures share one window onto the world, so art code below works in world px.
const OX = 100, OY = 96, TW = 296, TH = 136;
const CX = 248;

type Ctx = CanvasRenderingContext2D;
type Box = [x0: number, y0: number, x1: number, y1: number];

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, c: number, a = 1) {
  ctx.fillStyle = css(rgb(c), a);
  ctx.fillRect(x, y, w, h);
}

/** Fill a silhouette pixel by pixel with a 1 px ink outline around it. */
function shape(ctx: Ctx, [x0, y0, x1, y1]: Box, inside: (x: number, y: number) => boolean, tone: (x: number, y: number) => number) {
  for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
    if (inside(x, y)) rect(ctx, x, y, 1, 1, tone(x, y));
    else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) rect(ctx, x, y, 1, 1, INK);
  }
}

/** A straight 2 px rod with ink either side, for legs and wire. */
function rod(ctx: Ctx, xa: number, ya: number, xb: number, yb: number, w: number, lit: number, dark: number) {
  const n = Math.max(Math.abs(xb - xa), Math.abs(yb - ya));
  const at = (k: number) => [Math.round(xa + ((xb - xa) * k) / n), Math.round(ya + ((yb - ya) * k) / n)];
  for (let k = 0; k <= n; k++) { const [x, y] = at(k); rect(ctx, x - 1, y, w + 2, 1, INK); }
  for (let k = 0; k <= n; k++) { const [x, y] = at(k); rect(ctx, x, y, w, 1, dark); rect(ctx, x, y, 1, 1, lit); }
}

function paintGrate(ctx: Ctx, left: number, right: number) {
  rect(ctx, left - 1, GRATE_Y + 7, right - left + 2, 6, INK);
  rect(ctx, left, GRATE_Y + 8, right - left, 4, STEEL.lo);
  for (let x = left; x < right; x += 6) rect(ctx, x, GRATE_Y + 8, 2, 4, 0x6a6372);
  rect(ctx, left, GRATE_Y + 8, right - left, 1, 0x8a8496);
}

/** Leave the coal bed open between the side walls, with a shadowed inner edge. */
function cutCoalWindow(ctx: Ctx, left: number, right: number) {
  ctx.clearRect(left + 8, GRATE_Y + 12, right - left - 16, 6);
  rect(ctx, left + 7, GRATE_Y + 12, 1, 6, INK);
  rect(ctx, right - 8, GRATE_Y + 12, 1, 6, INK);
}

/** Rounded-rectangle test on inclusive pixel bounds, with separate top and bottom corner radii. */
const inRound = ([x0, y0, x1, y1]: Box, rTop: number, rBot: number) => (x: number, y: number) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const top = y - y0 < rTop, bot = y1 - y < rBot;
  const r = top ? rTop : bot ? rBot : 0;
  const dx = Math.max(0, r - (x - x0), r - (x1 - x));
  const dy = top ? rTop - (y - y0) : bot ? rBot - (y1 - y) : 0;
  return dx * dx + dy * dy <= r * r + r * 0.4;
};

// ---- Lv.1: a red tabletop camping grill on a hallabong crate

function paintCampBody(ctx: Ctx) {
  const { left, right } = GRILL_LAYOUTS[1];
  // Fruit crate stand: two slats between corner posts.
  const cl = 192, cr = 304, ct = 203;
  rect(ctx, cl + 4, ct + 20, cr - cl - 2, 2, 0x000000, 0.4);
  rect(ctx, cl - 1, ct - 1, cr - cl + 2, 21, INK);
  for (let s = 0; s < 2; s++) {
    const y = ct + 3 + s * 8;
    rect(ctx, cl, y, cr - cl, 7, s ? 0x744a2a : WOOD.mid);
    rect(ctx, cl, y, cr - cl, 1, s ? WOOD.mid : 0xa87444);
    rect(ctx, cl, y + 6, cr - cl, 1, WOOD.lo);
    for (let x = cl + 14 + s * 9; x < cr - 14; x += 31) rect(ctx, x, y + 3, 9 + ((x * 3) % 7), 1, 0x744a2a);
  }
  for (const x of [cl, cr - 7]) {
    rect(ctx, x - 1, ct, 9, 20, INK);
    rect(ctx, x, ct, 7, 19, 0x9a6a3c);
    rect(ctx, x, ct, 1, 19, WOOD.hi);
    rect(ctx, x + 6, ct, 1, 19, WOOD.lo);
    for (const y of [ct + 6, ct + 14]) rect(ctx, x + 3, y, 1, 1, 0xe8d8b0);
  }
  // Table edge on top, lit by the coals above it.
  rect(ctx, cl - 4, ct - 3, cr - cl + 8, 5, INK);
  rect(ctx, cl - 3, ct - 2, cr - cl + 6, 3, 0xa8703e);
  rect(ctx, cl - 3, ct - 2, cr - cl + 6, 1, 0xe0a868);
  // Stencilled hallabong: the fruit's top knob, a leaf, and a paper label behind it.
  rect(ctx, CX - 11, ct + 3, 22, 16, 0xf0e2c0);
  rect(ctx, CX - 11, ct + 18, 22, 1, 0xb8a47c);
  for (let y = -5; y <= 5; y++) for (let x = -6; x <= 6; x++) if ((x * x) / 36 + (y * y) / 25 <= 1.02) rect(ctx, CX + x, ct + 12 + y, 1, 1, x + y > 4 ? 0xd06a1c : 0xf39a2b);
  rect(ctx, CX - 2, ct + 5, 4, 2, 0xf39a2b);
  rect(ctx, CX - 4, ct + 9, 2, 2, 0xffd88a);
  rect(ctx, CX, ct + 4, 1, 1, 0x4a7a34);
  rect(ctx, CX + 1, ct + 4, 4, 2, 0x5aa04a);

  // Folding wire legs: two splayed wires a side with a cross brace, standing on the table edge.
  for (const s of [-1, 1]) {
    const x = CX + s * 30;
    rod(ctx, x - s * 4, 187, x - s * 9, 199, 1, STEEL.mid, STEEL.mid);
    rod(ctx, x + s * 4, 187, x + s * 12, 199, 2, STEEL.hi, STEEL.mid);
    rect(ctx, x - 7, 193, 15, 1, STEEL.mid);
  }

  // Wire carry handles on both ends.
  for (const s of [-1, 1]) {
    const x = s < 0 ? left - 5 : right + 1;
    rect(ctx, x - 1, 166, 6, 12, INK);
    rect(ctx, x, 167, 4, 10, STEEL.mid);
    ctx.clearRect(x + (s < 0 ? 2 : 0), 169, 2, 6);
    rect(ctx, x + (s < 0 ? 0 : 3), 167, 1, 10, STEEL.hi);
  }

  // Firebox: pressed enamel steel.
  const box: Box = [left, GRATE_Y + 11, right - 1, 186];
  shape(ctx, box, inRound(box, 0, 8), (x, y) => {
    if (y <= GRATE_Y + 19) return RED.hi;
    if (y >= 184) return RED.deep;
    if (y >= 180 || x > right - 6) return RED.lo;
    if (y >= 177 && bayer(x, y) < 0.5) return RED.lo;
    if (x < left + 3) return RED.hi;
    return RED.mid;
  });
  rect(ctx, left + 1, GRATE_Y + 20, right - left - 2, 1, RED.lo); // crease under the lip
  rect(ctx, left + 10, GRATE_Y + 18, 26, 1, RED.spec);
  cutCoalWindow(ctx, left, right);
  paintGrate(ctx, left - 2, right + 2);
}

/** Open: the lid swings up on its back hinge, so you look into its sooty inside. */
function paintCampOpen(ctx: Ctx) {
  const { left, right } = GRILL_LAYOUTS[1];
  const box: Box = [left + 2, 121, right - 3, GRATE_Y + 9];
  const inner = inRound([left + 6, 125, right - 7, GRATE_Y + 9], 9, 0);
  shape(ctx, box, inRound(box, 12, 0), (x, y) => {
    if (!inner(x, y)) return y < 123 ? RED.hi : x > right - 7 ? RED.lo : RED.mid;
    if (!inner(x, y - 2) || !inner(x - 1, y)) return 0x120a0e;
    const warm = (y - 134) / 22; // coal light climbing the back
    return bayer(x, y) < warm * 0.75 ? 0x5a2418 : 0x2c1618;
  });
  rect(ctx, left + 14, 121, 24, 1, RED.spec);
}

function paintCampLid(ctx: Ctx) {
  const { left, right } = GRILL_LAYOUTS[1];
  // Wooden grip on two steel posts.
  rect(ctx, CX - 17, 116, 34, 6, INK);
  rect(ctx, CX - 16, 117, 32, 4, WOOD.mid);
  rect(ctx, CX - 16, 117, 32, 1, WOOD.hi);
  rect(ctx, CX - 16, 120, 32, 1, WOOD.lo);
  for (const x of [CX - 12, CX + 9]) { rect(ctx, x - 1, 121, 5, 5, INK); rect(ctx, x, 121, 3, 5, STEEL.mid); rect(ctx, x, 121, 1, 5, STEEL.hi); }
  const box: Box = [left - 1, 125, right, GRATE_Y + 10];
  shape(ctx, box, inRound(box, 14, 0), (x, y) => {
    const d = y - 125;
    const edge = inRound(box, 14, 0);
    if (!edge(x, y - 2)) return RED.hi;
    if (y >= 154) return RED.lo;
    if (y >= 152) return y === 152 ? RED.deep : RED.hi; // rolled rim
    if (x > right - 7) return RED.lo;
    if (d > 21 || (d > 18 && bayer(x, y) < 0.5)) return RED.lo;
    if (x < left + 3) return RED.hi;
    return RED.mid;
  });
  // Enamel shine: one long glint and a short one.
  rect(ctx, left + 13, 129, 30, 2, RED.spec);
  rect(ctx, left + 46, 129, 6, 2, RED.spec);
  rect(ctx, left + 5, 137, 2, 9, RED.hi);
  // Side latches.
  for (const x of [left + 3, right - 9]) { rect(ctx, x - 1, 149, 8, 9, INK); rect(ctx, x, 150, 6, 7, STEEL.mid); rect(ctx, x, 150, 6, 1, STEEL.hi); rect(ctx, x + 2, 153, 2, 2, STEEL.lo); }
}

// ---- Lv.2: the backyard kettle

const BOWL_TOP = GRATE_Y + 11, BOWL_H = 40;
const DOME_TOP = 114, DOME_BASE = GRATE_Y + 10;
/** Half-width of a kettle half at `t` of its depth (0 at the rim, 1 at the pole). */
const curve = (t: number, r: number, p: number) => (t < 0 || t > 1 ? -1 : r * Math.pow(1 - Math.pow(t, p), 1 / p));

function wheel(ctx: Ctx, cx: number, cy: number) {
  for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) {
    const d = Math.hypot(x, y);
    if (d > 7.3) continue;
    rect(ctx, cx + x, cy + y, 1, 1, d > 6.3 ? INK : d > 4.2 ? (x + y < -4 ? 0x6a6480 : 0x2e2836) : d > 3.3 ? INK : d > 1.2 ? STEEL.mid : STEEL.hi);
  }
}

function paintKettleBody(ctx: Ctx) {
  const { left, right } = GRILL_LAYOUTS[2];
  const r = (right - left) / 2;
  rect(ctx, 178, 223, 142, 2, 0x000000, 0.4);
  // Back leg, then the splayed front pair with the wheels.
  rod(ctx, CX + 13, 190, CX + 22, 221, 2, STEEL.lo, 0x2e2836);
  rod(ctx, CX - 34, 184, CX - 52, 216, 3, STEEL.hi, STEEL.lo);
  rod(ctx, CX + 32, 184, CX + 50, 216, 3, STEEL.hi, STEEL.lo);
  // Shelf wire between the legs.
  rect(ctx, CX - 48, 211, 97, 3, INK);
  rect(ctx, CX - 47, 212, 95, 1, STEEL.mid);
  wheel(ctx, CX - 52, 217);
  wheel(ctx, CX + 52, 217);
  // Ash catcher: a dull steel pan hung under the bowl.
  const pan: Box = [CX - 19, 199, CX + 18, 207];
  shape(ctx, pan, inRound(pan, 0, 5), (x, y) => (y < 201 ? STEEL.hi : x < CX - 14 ? STEEL.hi : x > CX + 8 || y > 205 ? STEEL.lo : STEEL.mid));
  rect(ctx, CX - 4, 195, 8, 5, INK);
  rect(ctx, CX - 3, 195, 6, 4, STEEL.lo);

  const inside = (x: number, y: number) => Math.abs(x + 0.5 - CX) <= curve((y - BOWL_TOP) / BOWL_H, r, 2.1);
  shape(ctx, [left, BOWL_TOP, right - 1, BOWL_TOP + BOWL_H], inside, (x, y) => {
    const t = (y - BOWL_TOP) / BOWL_H;
    const n = (x + 0.5 - CX) / Math.max(1, curve(t, r, 2.1));
    if (y <= GRATE_Y + 18) return BLACK.gloss; // lip above the coal window
    if (y === GRATE_Y + 19) return BLACK.hi;
    if (!inside(x - 2, y) || (n < 0 && !inside(x, y + 2))) return BLACK.gloss; // moonlit edge
    if (!inside(x + 2, y) || !inside(x, y + 2)) return 0x7a3420; // ember bounce
    // A soft curved sheen down the left of the bowl.
    const sheen = Math.abs(n + 0.8);
    if (sheen < 0.06 && t < 0.8) return BLACK.gloss;
    if (sheen < 0.14 && t < 0.86) return BLACK.hi;
    if (n > 0.7 || t > 0.8) return BLACK.deep;
    return bayer(x, y) < (-0.1 - n) * 0.8 ? 0x241e2c : BLACK.mid;
  });
  cutCoalWindow(ctx, left, right);
  // Side handle (right); the lid hook takes the left.
  rect(ctx, right - 1, 161, 11, 7, INK);
  rect(ctx, right, 162, 9, 4, WOOD.mid);
  rect(ctx, right, 162, 9, 1, WOOD.hi);
  paintGrate(ctx, left, right);
  rect(ctx, left - 2, GRATE_Y + 7, 3, 9, INK); // enamel rim ends
  rect(ctx, right - 1, GRATE_Y + 7, 3, 9, INK);
  rect(ctx, left - 1, GRATE_Y + 8, 2, 7, BLACK.gloss);
  rect(ctx, right - 1, GRATE_Y + 8, 2, 7, BLACK.hi);
}

/** Open: the lid hangs by its hook off the left rim, dome facing out. Drawn behind the bowl. */
function paintKettleOpen(ctx: Ctx) {
  const cx = 158, cy = 186, rx = 24, ry = 33;
  const inside = (x: number, y: number) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
  shape(ctx, [cx - rx, cy - ry, cx + rx, cy + ry], inside, (x, y) => {
    const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry, d = Math.hypot(u, v);
    if (d > 0.9) return u + v < 0 ? STEEL.mid : STEEL.lo; // rolled rim
    if (d > 0.83) return INK;
    const a = Math.atan2(v, u);
    if (d > 0.62 && d < 0.72 && a < -2 && a > -2.9) return BLACK.spec;
    if (d > 0.54 && d < 0.78 && (a < -1.8 || a > 2.8)) return BLACK.gloss;
    if (u + v < -0.3) return BLACK.hi;
    return u + v > 0.55 ? BLACK.deep : BLACK.mid;
  });
  // Grip, seen nearly end-on, and the wire hook over the rim.
  rect(ctx, cx - 13, cy - 7, 6, 15, INK);
  rect(ctx, cx - 12, cy - 6, 4, 13, WOOD.mid);
  rect(ctx, cx - 12, cy - 6, 1, 13, WOOD.hi);
  rect(ctx, cx + 1, 150, 10, 3, INK);
  rect(ctx, cx + 2, 151, 8, 1, STEEL.hi);
  rect(ctx, cx + 1, 151, 3, 5, INK);
  rect(ctx, cx + 2, 151, 1, 5, STEEL.hi);
}

function paintKettleLid(ctx: Ctx) {
  const { left, right } = GRILL_LAYOUTS[2];
  const r = (right - left) / 2 + 1;
  const h = DOME_BASE - DOME_TOP;
  // Wood grip on steel posts.
  rect(ctx, CX - 17, 105, 34, 6, INK);
  rect(ctx, CX - 16, 106, 32, 4, WOOD.mid);
  rect(ctx, CX - 16, 106, 32, 1, WOOD.hi);
  rect(ctx, CX - 16, 109, 32, 1, WOOD.lo);
  for (const x of [CX - 12, CX + 9]) { rect(ctx, x - 1, 110, 5, 5, INK); rect(ctx, x, 110, 3, 5, STEEL.mid); rect(ctx, x, 110, 1, 5, STEEL.hi); }
  const half = (y: number) => curve((DOME_BASE - 3 - y) / (h - 3), r - 1, 2.1);
  const inside = (x: number, y: number) => (y > DOME_BASE - 3 && y <= DOME_BASE ? Math.abs(x + 0.5 - CX) <= r : Math.abs(x + 0.5 - CX) <= half(y));
  shape(ctx, [left - 1, DOME_TOP, right, DOME_BASE], inside, (x, y) => {
    const u = (x + 0.5 - CX) / r, v = (DOME_BASE - y) / h;
    if (y > DOME_BASE - 3) return y === DOME_BASE - 2 ? STEEL.mid : STEEL.lo; // rolled rim
    if (y === DOME_BASE - 3) return INK;
    if (!inside(x - 1, y - 1) || !inside(x, y - 1)) return u < 0.35 ? BLACK.gloss : BLACK.hi;
    const d = Math.hypot(u, v), a = Math.atan2(v, -u); // a: 0 at the left rim, pi/2 at the top
    if (d > 0.76 && d < 0.83 && a > 0.55 && a < 1.15) return BLACK.spec; // window-light streak
    if (d > 0.7 && d < 0.88 && a > 0.3 && a < 1.35) return BLACK.gloss;
    if (d > 0.6 && a < 1.6) return BLACK.hi;
    if (v < 0.22 && bayer(x, y) < 0.35 - v) return 0x4a221c; // ember bounce along the rim
    if (u > 0.62) return BLACK.deep;
    return d > 0.45 && a < 1.75 && bayer(x, y) < 0.5 ? BLACK.hi : BLACK.mid;
  });
  // Damper disc on the right shoulder.
  const dx = LID_DAMPER.x, dy = LID_DAMPER.y;
  const disc: Box = [dx - 9, dy - 5, dx + 9, dy + 5];
  shape(ctx, disc, (x, y) => ((x - dx) / 9.4) ** 2 + ((y - dy) / 5.4) ** 2 <= 1, (x, y) => (x - dx + (y - dy) * 2 < -5 ? STEEL.hi : x - dx + (y - dy) * 2 > 7 ? STEEL.lo : STEEL.mid));
}
const LID_DAMPER = { x: 293, y: 134 };

const BAKED = {
  1: { body: paintCampBody, open: paintCampOpen, lid: paintCampLid },
  2: { body: paintKettleBody, open: paintKettleOpen, lid: paintKettleLid },
};

class BakedGrillArt implements GrillTierArt {
  readonly lidCoversFrames = false;
  private open: Phaser.GameObjects.Image;
  private closed: Phaser.GameObjects.Image;
  private lidG: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private level: 1 | 2) {
    const img = (part: 'body' | 'open' | 'lid') => {
      const key = `grill-tier${level}-${part}-v1`;
      if (!scene.textures.exists(key)) {
        const tex = scene.textures.createCanvas(key, TW, TH)!;
        const ctx = tex.getContext();
        ctx.translate(-OX, -OY);
        BAKED[level][part](ctx);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        tex.refresh();
      }
      return scene.add.image(OX, OY, key).setOrigin(0);
    };
    // Depths around BeachShackArt's: coals -2, coal glow 2, wisps 3. The closed lid sits over the glow so
    // the light stays under it.
    this.open = img('open').setDepth(-3);
    img('body').setDepth(0);
    this.closed = img('lid').setDepth(2.5).setVisible(false);
    this.lidG = scene.add.graphics().setDepth(2.6);
  }

  body(g: Phaser.GameObjects.Graphics, vent: number, lidClosed: boolean): void {
    this.open.setVisible(!lidClosed);
    this.closed.setVisible(lidClosed);
    const y = this.level === 1 ? GRATE_Y + 32 : GRATE_Y + 36;
    for (let k = -1; k <= 1; k++) {
      const x = CX + k * 12;
      g.fillStyle(INK).fillRect(x - 4, y - 1, 8, 4);
      g.fillStyle(vent, 0.9).fillRect(x - 3, y, 6, 2);
      g.fillStyle(vent, 0.22).fillRect(x - 4, y + 3, 8, 1);
    }
    if (this.level === 2) g.fillStyle(vent, 0.7).fillRect(CX - 2, 196, 4, 2); // light down the ash chute
  }

  lid(_g: Phaser.GameObjects.Graphics, vent: number, lidClosed: boolean, rattle: number): void {
    const g = this.lidG.clear();
    if (!lidClosed) return;
    const r = rattleOffset(rattle);
    this.closed.setPosition(OX + r.x, OY + r.y);
    g.setPosition(r.x, r.y);
    if (this.level === 1) {
      for (let k = -1; k <= 1; k++) {
        g.fillStyle(INK).fillRect(CX + k * 14 - 5, 139, 10, 4);
        g.fillStyle(vent, 0.9).fillRect(CX + k * 14 - 4, 140, 8, 2);
      }
    } else {
      for (const [x, y] of [[-5, 0], [0, -3], [0, 2], [5, 0]]) {
        g.fillStyle(INK).fillRect(LID_DAMPER.x + x - 1, LID_DAMPER.y + y - 1, 3, 3);
        g.fillStyle(vent, 0.95).fillRect(LID_DAMPER.x + x - 1, LID_DAMPER.y + y, 3, 1);
      }
    }
  }
}
