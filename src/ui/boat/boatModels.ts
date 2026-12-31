// Geometry and pixel painting for the 6 boats. Side view, bow to the right, origin = hull center at
// the waterline (y = 0, up is negative). Each boat paints two layers so the avatar can sit between
// them: `back` (cabin, coolers, motor, masts) and `front` (the hull side, decal, kayak deck gear).
import { HULL_PIC } from '../../config/boatCosmeticsData';
import type { PaintPixels } from '../../systems/BoatPaint';
import { DECAL_ART, type DecalArea } from './decals';
import { INK, PixelGrid } from './pixelGrid';
import { shade, type Shades } from './shade';

export interface Pt { x: number; y: number; }

export interface BoatModel {
  w: number; h: number; below: number; // texture size; rows below the waterline
  x0: number; x1: number; // hull ends (stern, bow)
  top(x: number): number; // gunwale/deck row
  bot(x: number): number; // keel row
  factoryHull: number; // free factory hull color (a bought paint replaces it on any boat)
  bottomPaint?: number; // antifouling color below the waterline
  boot?: number; // boot stripe just above the waterline
  decal: DecalArea;
  coolerBox: { x: number; y: number; w: number; h: number }; // sticker strip on the cooler
  seat: Pt; rodBase: Pt; rodTip: Pt; cooler: Pt; landing: Pt;
  lights: { x: number; y: number; color: number }[];
  flagPost: Pt & { roof?: boolean }; // foot of the flag's pole: inside the cabin's roof, or at the stern of an open boat
  back(g: PixelGrid, post: PixelGrid): void; // `post` receives thin un-outlined details
  front(g: PixelGrid, hull: Shades): void;
  frontPost?(g: PixelGrid): void;
}

const COOLER = shade(0xe6ecee);
const GLASS = shade(0x2a6a7a);
const METAL = shade(0x5a5464);
const CHARCOAL = shade(0x3a3440);
const LIGHT_WARM = 0xffe08a;
const GOLD = { hi: 0xfff0a8, base: 0xf2b83c, lo: 0xb9782a };

/** Set a pixel only where the grid is still empty (paints behind what's there). */
function under(g: PixelGrid, x: number, y: number, c: number): void { if (!g.filled(x, y)) g.set(x, y, c); }
function underLine(g: PixelGrid, x0: number, y0: number, x1: number, y1: number, c: number): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) under(g, Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
}

/** Generic cooler/chest: lid rows on top, white body below, shaded left (cool) to right (warm). */
function cooler(g: PixelGrid, x: number, y: number, w: number, h: number, lid: number, lidRows = 3): void {
  const L = shade(lid);
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      if ((yy === 0) && (xx === 0 || xx === w - 1)) continue; // rounded lid corners
      let c: number;
      if (yy < lidRows) c = yy === 0 ? L.hi : yy === lidRows - 1 ? L.lo : L.base;
      else c = yy === h - 1 ? COOLER.lo : COOLER.base;
      if (yy >= lidRows && xx === 0) c = COOLER.lo;
      if (yy >= lidRows && xx === w - 1) c = COOLER.hi;
      g.set(x + xx, y + yy, c);
    }
  }
  // Rubber T-latches
  g.set(x + 1, y + lidRows - 1, INK); g.set(x + 1, y + lidRows, INK);
  g.set(x + w - 2, y + lidRows - 1, INK); g.set(x + w - 2, y + lidRows, INK);
}

/** Paint a hull between x0..x1 with 3-tone shading: warm rail and bow, cool lower flank and stern. */
function paintHull(g: PixelGrid, m: BoatModel, hull: Shades, kayak: boolean): void {
  const bottom = m.bottomPaint !== undefined ? shade(m.bottomPaint) : null;
  for (let x = m.x0; x <= m.x1; x++) {
    const t = Math.round(m.top(x)), b = Math.round(m.bot(x));
    if (b < t) continue;
    for (let y = t; y <= b; y++) {
      let c: number;
      if (y >= 0) c = bottom ? (y === b ? bottom.lo : bottom.base) : hull.deep;
      else if (y === t) c = hull.hi;
      else if (kayak) c = y === t + 2 || y === -1 ? hull.lo : hull.base;
      else if (y === t + 1) c = hull.lo; // shadow under the rub rail
      else if (y === -1 && m.boot !== undefined) c = m.boot;
      else if (y === -2) c = hull.lo;
      else c = hull.base;
      // Light comes from the bow side: bow columns warm, stern columns cool.
      if (y < 0 && y > t) {
        if (x >= m.x1 - 3 && c === hull.base) c = hull.hi;
        if (x <= m.x0 + 1 && c === hull.base) c = hull.lo;
      }
      g.set(x, y, c);
    }
  }
  // A short specular streak along the bow flank.
  if (!kayak) for (let x = m.x1 - 16; x <= m.x1 - 7; x++) if (x % 3 !== 0) g.set(x, Math.round(m.top(x)) + 2, hull.hi);
}

const ease = (v: number, p: number) => Math.pow(Math.max(0, Math.min(1, v)), p);

// ---------------------------------------------------------------- Level 1: Plywood Raft (50x20)
// v0.4 starter: a weathered plywood sheet lashed onto two blue plastic drums, a tiny lunchbox for a
// cooler, a bait tin on the bow and a tattered tangerine pennant. The plywood edge takes hull paint.
const DRUM = shade(0x3a6ab0);
const ROPE = 0xc8a86a;
const WOOD = shade(0x8a6a3a);
const drumAt = (x: number) => (Math.abs(x) >= 5 && Math.abs(x) <= 17);
const raft: BoatModel = {
  w: 50, h: 20, below: 4, x0: -22, x1: 22,
  top: (x) => (Math.abs(x) >= 21 ? -5 : -6), // chipped corners
  bot: (x) => (drumAt(x) ? 2 : -3),
  factoryHull: 0xb89a6a, // sun-bleached plywood
  decal: { x0: -20, x1: 20, yTop: -5, yBot: -4, cx: 0 },
  coolerBox: { x: -20, y: -11, w: 8, h: 4 },
  seat: { x: 3, y: -6 }, rodBase: { x: 9, y: -16 }, rodTip: { x: 33, y: -27 },
  cooler: { x: -17, y: -9 }, landing: { x: -17, y: -15 },
  lights: [], flagPost: { x: -22, y: -4 },
  back(_g, post) {
    // Tattered pennant on a broom-handle mast at the bow.
    post.vline(20, -15, -7, WOOD.base);
    post.set(20, -16, WOOD.hi);
    const flag = shade(0xf39a2b);
    post.hline(21, 23, -15, flag.base); post.hline(21, 22, -14, flag.lo); post.set(24, -15, flag.hi);
  },
  front(g, hull) {
    // Two blue drums under the deck, half sunk, with ribs.
    for (const [a, b] of [[-17, -5], [5, 17]]) {
      for (let x = a; x <= b; x++) for (let y = -2; y <= 2; y++) {
        let c = y === -2 ? DRUM.hi : y >= 0 ? DRUM.lo : DRUM.base;
        if (x === a || x === b) c = DRUM.lo;
        if ((x - a) % 4 === 2 && y < 0) c = DRUM.lo; // ribs
        if (y === 2) c = DRUM.deep;
        g.set(x, y, c);
      }
    }
    // Plywood slab: lit top edge, weathered face, plank seams with nail heads.
    for (let x = this.x0; x <= this.x1; x++) {
      const t = Math.round(this.top(x));
      for (let y = t; y <= -3; y++) {
        let c = y === t ? hull.hi : y === -3 ? hull.lo : hull.base;
        if (y > t && y < -3) {
          if ((x * 7 + y * 13) % 11 === 0) c = hull.lo; // weathering
          else if ((x * 5 + y * 3) % 17 === 0) c = hull.hi;
        }
        g.set(x, y, c);
      }
    }
    for (const sx of [-13, -4, 5, 14]) { g.vline(sx, -5, -4, hull.lo); g.set(sx + 1, -5, METAL.hi); }
    // Rope lashings over the deck edge down to each drum.
    for (const rx of [-11, 11]) for (let y = -6; y <= -1; y++) g.set(rx, y, y % 2 ? ROPE : shade(ROPE).lo);
    // Tiny lunchbox (the "cooler") at the stern with a wire handle.
    const box = shade(0xd8503a);
    for (let x = -21; x <= -13; x++) for (let y = -11; y <= -7; y++) {
      let c = y === -11 ? box.hi : y === -9 ? box.lo : y === -7 ? box.deep : box.base;
      if (x === -21 && y > -11) c = box.lo;
      if (x === -13 && y > -11) c = box.hi;
      g.set(x, y, c);
    }
    g.set(-17, -9, METAL.hi); g.set(-17, -8, METAL.base); // latch
    g.set(-19, -12, METAL.lo); g.set(-15, -12, METAL.lo); g.hline(-19, -15, -13, METAL.base); // wire handle
    // Bait tin on the bow.
    const tin = shade(0x9aa0aa);
    g.rect(15, -9, 3, 3, tin.base); g.hline(15, 17, -9, tin.hi); g.set(17, -8, tin.lo); g.set(16, -8, 0xe0503a);
  },
};

// ---------------------------------------------------------------- Level 2: Old Kayak (56x22)
const kayak: BoatModel = {
  w: 56, h: 22, below: 4, x0: -26, x1: 26,
  top: (x) => { const t = Math.abs(x) / 26; return -5 - (t > 0.55 ? Math.round(ease((t - 0.55) / 0.45, 1.5) * 2) : 0); },
  bot: (x) => 2 - Math.round(8.5 * ease(Math.abs(x) / 26, x > 0 ? 2.1 : 2.4)),
  factoryHull: 0xd86a2a,
  decal: { x0: -20, x1: 20, yTop: -4, yBot: -2, cx: 0 },
  coolerBox: { x: -23, y: -11, w: 13, h: 5 },
  seat: { x: 1, y: -2 }, rodBase: { x: 7, y: -13 }, rodTip: { x: 34, y: -25 },
  cooler: { x: -17, y: -10 }, landing: { x: -17, y: -17 },
  lights: [], flagPost: { x: -25, y: -5 },
  back(g) {
    // Cockpit coaming behind the paddler.
    g.hline(-9, 6, -6, 0x2a2630);
    g.hline(-8, 5, -7, 0x4a4352);
  },
  front(g, hull) {
    paintHull(g, this, hull, true);
    // Bungee lacing on the bow and stern decks.
    for (const x of [10, 13, 16, 19, -7]) g.set(x, Math.round(this.top(x)), INK);
    // Paddle lying along the side.
    const BL = shade(0xf5d94a);
    for (let x = -13; x <= 11; x++) { g.set(x, -3, x % 4 === 0 ? CHARCOAL.hi : CHARCOAL.base); }
    g.stamp(12, -5, ['.kkkk.', 'k#oo#k', 'k+++#k', '.kkkk.'], { k: INK, '#': BL.base, o: BL.hi, '+': BL.lo });
    g.stamp(-19, -5, ['.kkkk.', 'k#oo#k', 'k#+++k', '.kkkk.'], { k: INK, '#': BL.base, o: BL.hi, '+': BL.lo });
    // Yeti-style cooler strapped to the stern deck, with tie-down straps.
    cooler(g, -24, -14, 15, 9, 0xe6ecee, 3);
    const strap = shade(0xf39a2b);
    for (const sx of [-21, -12]) {
      g.vline(sx, -14, -12, strap.base); g.set(sx, -14, strap.hi);
      for (let y = Math.round(this.top(sx)) + 1; y <= -2; y++) g.set(sx, y, strap.lo);
    }
  },
};

// ---------------------------------------------------------------- Level 3: Fishing Dinghy (68x28)
const dinghy: BoatModel = {
  w: 68, h: 28, below: 5, x0: -28, x1: 32,
  top: (x) => (x < 12 ? -10 : -10 - Math.round(ease((x - 12) / 20, 2) * 2)),
  bot: (x) => (x > 10 ? 3 - Math.round(ease((x - 10) / 22, 1.6) * 15) : x < -24 ? 2 : 3),
  factoryHull: 0x3d8fb5, bottomPaint: 0x8a2a32, boot: 0xeaf4ef,
  decal: { x0: -27, x1: 31, yTop: -8, yBot: -3, cx: 2 },
  coolerBox: { x: -25, y: -16, w: 15, h: 5 },
  seat: { x: 3, y: -6 }, rodBase: { x: 9, y: -17 }, rodTip: { x: 42, y: -31 },
  cooler: { x: -17, y: -15 }, landing: { x: -17, y: -21 },
  lights: [{ x: 29, y: -17, color: 0x7fdc6a }], flagPost: { x: -28, y: -9 },
  back(g, post) {
    // Outboard motor hanging off the transom.
    const cow = shade(0xd8dce0);
    g.rect(-34, -17, 5, 6, cow.base); g.hline(-33, -30, -17, cow.hi); g.hline(-34, -30, -12, cow.lo);
    g.hline(-34, -30, -15, 0xf39a2b);
    g.rect(-32, -11, 2, 13, METAL.base); g.vline(-31, -11, 2, METAL.lo);
    g.rect(-34, 3, 5, 1, CHARCOAL.base); g.set(-33, 1, CHARCOAL.hi); g.set(-33, 2, CHARCOAL.base);
    // Twin coolers: tangerine and turquoise lids.
    cooler(g, -26, -19, 8, 10, 0xf39a2b, 3);
    cooler(g, -17, -19, 8, 10, 0x3fc6c0, 3);
    // Bow light post.
    post.vline(29, -16, -13, METAL.lo);
    // Tiller arm.
    post.line(-29, -13, -23, -15, CHARCOAL.base);
  },
  front(g, hull) { paintHull(g, this, hull, false); },
};

// ---------------------------------------------------------------- Level 4: Jeju Skiff (76x30)
const skiff: BoatModel = {
  w: 76, h: 30, below: 5, x0: -33, x1: 36,
  top: (x) => (x < 8 ? -11 : -11 - Math.round(ease((x - 8) / 28, 2) * 3)),
  bot: (x) => (x > 6 ? 3 - Math.round(ease((x - 6) / 30, 1.5) * 17) : x < -29 ? 2 : 3),
  factoryHull: 0xf0e4c6, bottomPaint: 0x2c3a6a, boot: 0x3fc6c0,
  decal: { x0: -32, x1: 35, yTop: -9, yBot: -3, cx: -8 },
  coolerBox: { x: -30, y: -17, w: 13, h: 5 },
  seat: { x: 9, y: -7 }, rodBase: { x: 15, y: -18 }, rodTip: { x: 50, y: -33 },
  cooler: { x: -25, y: -15 }, landing: { x: -25, y: -22 },
  lights: [{ x: -9, y: -25, color: LIGHT_WARM }], flagPost: { x: -33, y: -10 },
  back(g, post) {
    const cow = shade(0x2a2630);
    g.rect(-38, -19, 5, 7, cow.base); g.hline(-37, -34, -19, cow.hi); g.hline(-38, -34, -16, 0xf39a2b);
    g.rect(-36, -12, 2, 14, METAL.base); g.vline(-35, -12, 2, METAL.lo);
    g.rect(-38, 3, 5, 1, CHARCOAL.base);
    // Ice chest
    cooler(g, -31, -20, 13, 11, 0x2c3a6a, 3);
    // Center console with a slanted windshield.
    const con = shade(0x6a6472);
    g.rect(-14, -20, 11, 10, con.base); g.hline(-14, -4, -20, con.hi); g.vline(-14, -19, -10, con.lo); g.vline(-4, -19, -10, con.hi);
    g.hline(-12, -6, -17, CHARCOAL.base); // gauge strip
    g.set(-10, -17, 0x7fdc6a); g.set(-7, -17, 0xf5d94a);
    const ws: [number, number, number][] = [[-24, -11, -8], [-23, -12, -7], [-22, -12, -6], [-21, -13, -5]];
    for (const [y, a, b] of ws) for (let x = a; x <= b; x++) g.set(x, y, (x - a + (y + 24)) % 5 === 1 ? GLASS.hi : GLASS.base);
    // Rods standing in the stern holders (behind everything).
    underLineRod(post, -32, -12, -37, -25);
    underLineRod(post, -28, -12, -31, -25);
    // Steering wheel on the console's side.
    post.set(-3, -18, INK); post.set(-2, -17, INK); post.set(-3, -16, INK); post.set(-4, -17, METAL.hi);
    post.vline(-9, -25, -25, METAL.lo);
  },
  front(g, hull) { paintHull(g, this, hull, false); },
};

function underLineRod(g: PixelGrid, x0: number, y0: number, x1: number, y1: number): void {
  underLine(g, x0, y0, x1, y1, CHARCOAL.base);
  under(g, x1, y1, 0xeaf4ef);
  under(g, x0 + Math.sign(x1 - x0), y0 - 2, 0xf39a2b); // reel
}

// ---------------------------------------------------------------- Level 5: Haenyeo Trawler (86x33)
const trawler: BoatModel = {
  w: 86, h: 33, below: 6, x0: -40, x1: 41,
  top: (x) => (x < 14 ? -13 : -13 - Math.round(ease((x - 14) / 27, 2) * 4)),
  bot: (x) => (x > 10 ? 4 - Math.round(ease((x - 10) / 31, 1.4) * 21) : x < -34 ? 4 - Math.ceil((-34 - x) * 0.4) : 4),
  factoryHull: 0xc8473a, bottomPaint: 0x1d1b4a, boot: 0xeaf4ef,
  decal: { x0: -39, x1: 40, yTop: -11, yBot: -3, cx: -12 },
  coolerBox: { x: -5, y: -18, w: 13, h: 5 },
  seat: { x: 20, y: -9 }, rodBase: { x: 26, y: -20 }, rodTip: { x: 60, y: -35 },
  cooler: { x: 1, y: -16 }, landing: { x: 1, y: -23 },
  lights: [{ x: -37, y: -27, color: LIGHT_WARM }, { x: -11, y: -27, color: LIGHT_WARM }, { x: 39, y: -19, color: 0x7fdc6a }],
  flagPost: { x: -14, y: -17, roof: true },
  back(g, post) {
    // Stern gantry with a net draped to the rail.
    g.rect(-38, -26, 2, 13, METAL.base); g.vline(-38, -26, -14, METAL.hi);
    g.hline(-41, -33, -26, METAL.lo);
    for (let x = -35; x <= -27; x++) {
      const yTop = -25 + Math.round(((x + 35) / 8) * 11);
      for (let y = yTop; y <= -14; y++) if ((x + y) % 3 === 0 || (x - y) % 3 === 0) under(post, x, y, 0x9a8a62);
      if (x % 3 === 0) under(post, x, yTop, 0xf39a2b);
    }
    // Wheelhouse: red roof, white walls, three windows.
    const wall = shade(0xe8e0cc), roof = shade(0xc8473a);
    g.rect(-30, -23, 22, 11, wall.base); g.vline(-30, -23, -12, wall.lo); g.vline(-9, -23, -12, wall.hi);
    g.hline(-30, -9, -15, roof.lo);
    g.rect(-32, -25, 26, 2, roof.base); g.hline(-31, -7, -25, roof.hi);
    for (const wx of [-27, -21, -15]) {
      g.rect(wx, -21, 4, 4, GLASS.base); g.set(wx, -21, GLASS.hi); g.set(wx + 1, -20, GLASS.hi); g.hline(wx, wx + 3, -18, GLASS.lo);
    }
    // Deck freezer
    cooler(g, -6, -20, 15, 9, 0x3fc6c0, 2);
    post.vline(-11, -27, -26, METAL.lo);
    post.vline(39, -18, -17, METAL.lo);
  },
  front(g, hull) { paintHull(g, this, hull, false); },
};

// ---------------------------------------------------------------- Level 6: Island Cruiser (96x36)
const cruiser: BoatModel = {
  w: 96, h: 36, below: 6, x0: -46, x1: 46,
  top: (x) => (x < 10 ? -14 : -14 - Math.round(ease((x - 10) / 36, 2) * 4)),
  bot: (x) => (x > 8 ? 4 - Math.round(ease((x - 8) / 38, 1.3) * 22) : x < -40 ? 4 - Math.ceil((-40 - x) * 0.4) : 4),
  factoryHull: 0x2a3566, bottomPaint: 0x8a2a32, boot: 0xf5d94a,
  decal: { x0: -45, x1: 45, yTop: -12, yBot: -3, cx: -16 },
  coolerBox: { x: 4, y: -19, w: 15, h: 5 },
  seat: { x: 30, y: -11 }, rodBase: { x: 36, y: -22 }, rodTip: { x: 72, y: -38 },
  cooler: { x: 11, y: -18 }, landing: { x: 11, y: -25 },
  lights: [
    { x: -31, y: -30, color: LIGHT_WARM }, { x: -19, y: -30, color: LIGHT_WARM }, { x: -7, y: -30, color: LIGHT_WARM },
    { x: 45, y: -22, color: 0x7fdc6a }, { x: -46, y: -17, color: 0xeaf4ef },
  ],
  flagPost: { x: -4, y: -19, roof: true },
  back(g, post) {
    const wall = shade(0xeeeae0), roof = shade(0x2a3566);
    g.rect(-34, -25, 35, 12, wall.base); g.vline(-34, -25, -13, wall.lo); g.vline(0, -25, -13, wall.hi);
    g.hline(-34, 0, -16, 0x3fc6c0);
    g.rect(-36, -27, 39, 2, roof.base); g.hline(-35, 2, -27, roof.hi);
    for (const wx of [-31, -23, -15, -7]) {
      g.rect(wx, -23, 6, 5, GLASS.base); g.set(wx, -23, GLASS.hi); g.set(wx + 1, -22, GLASS.hi); g.set(wx + 2, -21, GLASS.hi);
      g.hline(wx, wx + 5, -19, GLASS.lo);
    }
    // Cold hold
    cooler(g, 3, -22, 17, 10, 0x2c3a6a, 3);
    // Flybridge rail with deck lights, and an antenna.
    post.hline(-32, -6, -29, METAL.hi);
    for (const px of [-31, -19, -7]) post.vline(px, -29, -29, METAL.lo);
    post.vline(-2, -30, -28, METAL.lo);
    // Three rods in the stern rocket launcher.
    underLineRod(post, -44, -15, -48, -29);
    underLineRod(post, -41, -15, -44, -30);
    underLineRod(post, -38, -15, -40, -30);
  },
  front(g, hull) { paintHull(g, this, hull, false); },
  frontPost(g) {
    // Bow pulpit rail.
    const t = (x: number) => Math.round(this.top(x));
    for (const px of [36, 41]) g.vline(px, t(px) - 3, t(px) - 1, METAL.hi);
    g.line(33, t(33) - 3, 45, t(45) - 3, METAL.hi);
  },
};

export const BOAT_MODELS: BoatModel[] = [raft, kayak, dinghy, skiff, trawler, cruiser];

export interface BoatLayers { back: PixelGrid; front: PixelGrid; }

const gridFor = (m: BoatModel) => new PixelGrid(m.w, m.h, m.w / 2, m.h - m.below);

/** The decal as it lands on the hull side: below the rail shadow, above the boot stripe. */
function decalOn(level: number, [index, color]: [number, number], front: PixelGrid): PixelGrid {
  const m = BOAT_MODELS[level - 1], art = DECAL_ART[level]?.[index], out = gridFor(m), d = gridFor(m);
  if (!art) return out;
  art.draw(d, m.decal, shade(color));
  if (art.outline) d.outline(INK);
  for (let x = m.x0 + 1; x < m.x1; x++) {
    const t = Math.round(m.top(x)) + 2, b = Math.round(Math.min(m.bot(x), m.decal.yBot));
    for (let y = t; y <= b; y++) { const c = d.get(x, y); if (c >= 0 && front.filled(x, y)) out.set(x, y, c); }
  }
  return out;
}

// ---------------------------------------------------------------- hand-painted hulls
// A hull picture is HULL_PIC pixels, with the middle of the waterline at the middle of its bottom edge.
const { w: PW, h: PH } = HULL_PIC, TONES = ['hi', 'base', 'lo', 'deep'] as const;
const toned = new Map<number, Uint8Array>();
/**
 * What takes paint on a boat's hull, and how the light falls there: 0 for nothing to paint, else 1 + the index in
 * TONES. The hull is painted once in four stand-in colors, so whatever sits on top of it is never in here.
 */
export function hullTones(level: number): Uint8Array {
  let out = toned.get(level);
  if (out) return out;
  const m = BOAT_MODELS[level - 1], g = gridFor(m);
  m.front(g, { hi: 0, base: 1, lo: 2, deep: 3 });
  out = Uint8Array.from({ length: PW * PH }, (_, i) => {
    const x = (i % PW) - PW / 2, y = Math.floor(i / PW) - PH, c = g.get(x, y);
    // Boats with a boot stripe have a rub rail too, along their top row. It keeps the coat.
    if (m.boot !== undefined && y === Math.round(m.top(x))) return 0;
    return c >= 0 && c < TONES.length ? c + 1 : 0;
  });
  toned.set(level, out);
  return out;
}

/** What shows through where a hull has no paint: the coat, and the decal on it. */
export function hullUnder(level: number, hullColor: number, decal: [number, number] | null): PaintPixels {
  const m = BOAT_MODELS[level - 1], out = new Int32Array(PW * PH).fill(hullColor);
  if (!decal) return out;
  const front = gridFor(m);
  m.front(front, shade(hullColor));
  const d = decalOn(level, decal, front);
  return out.map((c, i) => { const over = d.get((i % PW) - PW / 2, Math.floor(i / PW) - PH); return over >= 0 ? over : c; });
}

/**
 * Paint both layers. `decal` = [index, color] for boats 3-6; `stickers` = list of [rim, center]
 * colors for the mini rival stickers on the cooler; `art` = paint over the hull side; `trim` gilds the rail.
 */
export function paintBoat(level: number, hullColor: number, decal: [number, number] | null, stickers: [number, number][], art: PaintPixels | null = null, trim = false): BoatLayers {
  const m = BOAT_MODELS[level - 1];
  const above = m.h - m.below;
  const back = gridFor(m), backPost = gridFor(m), front = gridFor(m);
  const hull = shade(hullColor);

  m.back(back, backPost);
  m.front(front, hull);

  if (decal) {
    const d = decalOn(level, decal, front);
    for (let y = -above; y < 0; y++) for (let x = m.x0; x <= m.x1; x++) if (d.filled(x, y)) front.set(x, y, d.get(x, y));
  }
  if (art) {
    const tones = hullTones(level), shades = new Map<number, Shades>();
    art.forEach((c, i) => {
      if (c < 0 || !tones[i]) return;
      if (!shades.has(c)) shades.set(c, shade(c));
      front.set((i % PW) - PW / 2, Math.floor(i / PW) - PH, shades.get(c)![TONES[tones[i] - 1]]);
    });
  }

  if (trim) {
    for (let x = m.x0; x <= m.x1; x++) {
      const y = Math.round(m.top(x));
      if (front.filled(x, y)) front.set(x, y, x % 9 === 4 || x % 9 === 5 ? GOLD.hi : GOLD.base);
      if (front.filled(x, y + 1)) front.set(x, y + 1, GOLD.lo);
    }
  }

  // Mini rival stickers slapped on the cooler, collage style.
  const box = m.coolerBox;
  const mini = ['.AA.', 'ABBA', 'ABBA', '.AA.'];
  const coolerLayer = level <= 2 ? front : back; // raft lunchbox and kayak cooler sit on the front layer
  stickers.slice(0, 4).forEach(([rim, center], i) => {
    const step = Math.min(4, Math.floor((box.w - 4) / Math.max(1, Math.min(4, stickers.length) - 1)));
    coolerLayer.stamp(box.x + i * step, box.y + (i % 2), mini, { A: rim, B: center });
  });

  back.outline(INK);
  front.outline(INK);
  // Thin details go on after outlining so they stay 1px.
  for (let cy = 0; cy < m.h; cy++) for (let cx = 0; cx < m.w; cx++) {
    const c = backPost.get(cx - m.w / 2, cy - above);
    if (c >= 0 && !back.filled(cx - m.w / 2, cy - above)) back.set(cx - m.w / 2, cy - above, c);
  }
  m.frontPost?.(front);
  return { back, front };
}

/** Columns where the hull meets the water (for the foam line). */
export function waterlineSpan(level: number): [number, number] {
  const m = BOAT_MODELS[level - 1];
  let a = m.x1, b = m.x0;
  for (let x = m.x0; x <= m.x1; x++) if (m.bot(x) >= 0 && m.top(x) <= 0) { a = Math.min(a, x); b = Math.max(b, x); }
  return [a - 1, b + 1];
}
