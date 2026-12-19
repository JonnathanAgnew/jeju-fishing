// Paints one 24x32 avatar frame into a grid of (material, tone) cells, then resolves tones from
// hue-shifted ramps and wraps the silhouette in a dark navy outline.
import { CLOTH_COLORS, HAIR_COLORS, SKIN_TONES } from '../../config/avatarData';
import type { AvatarSettings } from '../../state/GameState';
import { luminance, mix, ramp, type Ramp } from './color';
import { FEMALE_HAIR, HAIR_X, MALE_HAIR } from './hairstyles';

export const FW = 24;
export const FH = 32;
export const OUTLINE = 0x1a1830;

/** Tones: 0 deep, 1 shadow, 2 base, 3 light, -1 = decide from neighbours (auto shading). */
type Tone = -1 | 0 | 1 | 2 | 3;
type Mat = 'skin' | 'hair' | 'top' | 'bot' | 'tee' | 'stripe' | 'boot' | 'sole' | 'metal' | 'rope'
  | 'lens' | 'strap' | 'white' | 'wrap' | 'blush' | 'lip' | 'ink' | 'scarf';
interface Cell { m: Mat; t: Tone; }

export type LegPose = 'stand' | 'stepL' | 'stepR' | 'sit';
export interface FramePose { legs: LegPose; bob: number; blink: boolean; look: number; swing: number; }

const AUTO_SHADE: ReadonlySet<Mat> = new Set<Mat>(['skin', 'top', 'bot', 'tee', 'boot', 'wrap', 'stripe', 'white']);

class Grid {
  cells: (Cell | null)[] = new Array(FW * FH).fill(null);
  get(x: number, y: number): Cell | null { return x < 0 || y < 0 || x >= FW || y >= FH ? null : this.cells[y * FW + x]; }
  set(x: number, y: number, m: Mat, t: Tone = -1): void {
    if (x < 0 || y < 0 || x >= FW || y >= FH) return;
    this.cells[y * FW + x] = { m, t };
  }
  rect(x: number, y: number, w: number, h: number, m: Mat, t: Tone = -1): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, m, t);
  }
  /** Horizontal run x0..x1 inclusive. */
  run(y: number, x0: number, x1: number, m: Mat, t: Tone = -1): void { for (let x = x0; x <= x1; x++) this.set(x, y, m, t); }
  clear(x: number, y: number): void { if (x >= 0 && y >= 0 && x < FW && y < FH) this.cells[y * FW + x] = null; }
  /** Recolor only cells that are already filled (for prints and patterns). */
  tint(x: number, y: number, m: Mat, t: Tone): void { if (this.get(x, y)) this.set(x, y, m, t); }
  is(x: number, y: number, m: Mat): boolean { return this.get(x, y)?.m === m; }
}

interface Body {
  female: boolean;
  torso: [number, number];
  shoulder: [number, number];
  armL: [number, number];
  armR: [number, number];
}
const MALE: Body = { female: false, torso: [7, 16], shoulder: [6, 17], armL: [4, 5], armR: [18, 19] };
const FEMALE: Body = { female: true, torso: [8, 15], shoulder: [7, 16], armL: [5, 6], armR: [17, 18] };

interface Leg { x0: number; x1: number; rows: number[]; foot: number[]; footX: number; }
interface LegPlan { hip: number[]; legs: [Leg, Leg]; sit: boolean; }

function legPlan(pose: LegPose): LegPlan {
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  if (pose === 'sit') {
    return {
      hip: [26, 27], sit: true,
      legs: [{ x0: 8, x1: 10, rows: [28, 29], foot: [30], footX: 0 }, { x0: 13, x1: 15, rows: [28, 29], foot: [30], footX: 0 }],
    };
  }
  const leg = (x0: number, lifted: boolean): Leg => lifted
    ? { x0, x1: x0 + 2, rows: range(24, 27), foot: [28, 29], footX: 1 }
    : { x0, x1: x0 + 2, rows: range(24, 28), foot: [29, 30], footX: 0 };
  return { hip: [22, 23], sit: false, legs: [leg(8, pose === 'stepL'), leg(13, pose === 'stepR')] };
}

interface Ctx { g: Grid; a: AvatarSettings; body: Body; U: number; plan: LegPlan; pose: FramePose; }

// ---------------- body ----------------

function drawLegs(c: Ctx): void {
  const { g, plan } = c;
  for (const y of plan.hip) g.run(y, 7, 16, 'skin');
  plan.legs.forEach((l, i) => {
    for (const y of l.rows) g.run(y, l.x0, l.x1, 'skin');
    const fx0 = i === 0 ? l.x0 - 1 : l.x0;
    for (const y of l.foot) g.run(y, fx0 + l.footX, fx0 + 3 + l.footX, 'skin');
  });
}

function armRows(c: Ctx, side: 0 | 1): { top: number; bottom: number; hand: number[] } {
  const U = c.U;
  // Walking swings one arm forward (foreshortened by a pixel) while the other hangs.
  const lift = c.pose.swing === 0 ? 0 : (side === 0 ? (c.pose.swing > 0 ? 1 : 0) : (c.pose.swing < 0 ? 1 : 0));
  return { top: 15 + U, bottom: 20 + U - lift, hand: [21 + U - lift, 22 + U - lift] };
}

function drawTorso(c: Ctx): void {
  const { g, body, U } = c;
  g.run(14 + U, body.shoulder[0], body.shoulder[1], 'skin');
  g.run(15 + U, body.armL[0], body.armR[1], 'skin');
  for (let y = 16 + U; y <= 21 + U; y++) g.run(y, body.torso[0], body.torso[1], 'skin');
  if (body.female) for (const y of [21 + U]) g.run(y, 7, 16, 'skin'); // hips flare
  ([0, 1] as const).forEach((side) => {
    const [x0, x1] = side === 0 ? body.armL : body.armR;
    const r = armRows(c, side);
    for (let y = r.top; y <= r.bottom; y++) g.run(y, x0, x1, 'skin');
    for (const y of r.hand) g.run(y, x0, x1, 'skin');
  });
}

function drawHead(c: Ctx): void {
  const { g, U, body, pose } = c;
  const lk = pose.look;
  g.run(13 + U, 11, 12, 'skin', 1); // neck, in the chin's shadow
  g.run(3 + U, 8, 15, 'skin');
  for (let y = 4; y <= 11; y++) g.run(y + U, 7, 16, 'skin');
  if (body.female) g.run(12 + U, 9, 14, 'skin'); else g.run(12 + U, 8, 15, 'skin');
  // Ears.
  for (let y = 7; y <= 9; y++) { g.set(6, y + U, 'skin'); g.set(17, y + U, 'skin', 1); }
  g.set(6, 8 + U, 'skin', 1);
  g.set(17, 8 + U, 'skin', 0);
  // Jaw: shade the right cheek and under the chin.
  for (let y = 5; y <= 11; y++) g.set(16, y + U, 'skin', 1);
  g.run(12 + U, body.female ? 9 : 8, body.female ? 14 : 15, 'skin', 1);
  g.set(body.female ? 9 : 8, 12 + U, 'skin', 2);
  // Face.
  const eL = 9 + lk, eR = 14 + lk;
  if (pose.blink) {
    g.run(9 + U, eL - 1, eL, 'ink', 2); g.run(9 + U, eR, eR + 1, 'ink', 2);
  } else {
    g.set(eL, 8 + U, 'ink', 2); g.set(eL, 9 + U, 'ink', 2);
    g.set(eR, 8 + U, 'ink', 2); g.set(eR, 9 + U, 'ink', 2);
    // Eye whites only when glancing (walk frames look right): pupils shift toward the motion.
    if (lk) { g.set(eL - 1, 9 + U, 'white', 3); g.set(eR - 1, 9 + U, 'white', 3); }
  }
  if (body.female) { g.set(eL - 1, 8 + U, 'ink', 2); g.set(eR + 1, 8 + U, 'ink', 2); }
  // Brows (only where no fringe covers them).
  for (const [x0, x1] of [[eL - 1, eL], [eR, eR + 1]]) for (let x = x0; x <= x1; x++) if (g.is(x, 6 + U, 'skin')) g.set(x, 6 + U, 'hair', body.female ? 1 : 0);
  g.set(12 + lk, 10 + U, 'skin', 1); // nose
  g.set(8 + lk, 10 + U, 'blush', 2); g.set(15 + lk, 10 + U, 'blush', 2);
  if (body.female) g.run(11 + U, 11 + lk, 12 + lk, 'lip', 2); else { g.set(11 + lk, 11 + U, 'skin', 0); g.set(12 + lk, 11 + U, 'skin', 1); }
}

/** Curls as staggered 3x2 clumps: lit top-left, shaded bottom-right. */
function curlTone(x: number, y: number): Tone {
  const shift = Math.floor(y / 2) % 2 ? 1 : 0;
  const p = (x + shift + 30) % 3;
  if (y % 2 === 0) return p === 0 ? 3 : 2;
  return p === 2 ? 1 : 2;
}

function drawHair(c: Ctx, layer: 'back' | 'front'): void {
  const { g, a, U } = c;
  const style = (a.body === 'female' ? FEMALE_HAIR : MALE_HAIR)[a.hair] ?? MALE_HAIR[0];
  style.forEach((row, ry) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      const x = HAIR_X + i, y = ry + U;
      if (layer === 'back') {
        if (ch === 'b') g.set(x, y, 'hair', 1);
        else if (ch === 'v') g.set(x, y, 'hair', 0);
        continue;
      }
      switch (ch) {
        case 'o': g.set(x, y, 'hair', 3); break;
        case '#': g.set(x, y, 'hair', 2); break;
        case 'x': g.set(x, y, 'hair', 1); break;
        case 'X': g.set(x, y, 'hair', 0); break;
        case 'C': g.set(x, y, 'hair', curlTone(x, ry)); break;
        case 'q': g.set(x, y, 'wrap', 3); break;
        case 'w': g.set(x, y, 'wrap', 2); break;
        case 'W': g.set(x, y, 'wrap', 1); break;
      }
    }
  });
}

// ---------------- outfits ----------------

function sleeves(c: Ctx, m: Mat, lastRow: number, t: Tone = -1): void {
  const { g, body } = c;
  ([0, 1] as const).forEach((side) => {
    const [x0, x1] = side === 0 ? body.armL : body.armR;
    const r = armRows(c, side);
    for (let y = r.top; y <= Math.min(r.bottom, lastRow + c.U); y++) g.run(y, x0, x1, m, t);
  });
}

function torsoFill(c: Ctx, m: Mat, toRow = 21): void {
  const { g, body, U } = c;
  g.run(14 + U, body.shoulder[0], body.shoulder[1], m);
  g.run(15 + U, body.armL[0], body.armR[1], m);
  for (let y = 16 + U; y <= toRow + U; y++) g.run(y, body.torso[0], body.torso[1], m);
  if (body.female && toRow >= 21) g.run(21 + U, 7, 16, m);
}

/** Bottoms over hips and legs: `cover` leg rows from the top (Infinity = full length). */
function legsFill(c: Ctx, m: Mat, cover: number, flare = 0): void {
  const { g, plan } = c;
  for (const y of plan.hip) g.run(y, 7, 16, m);
  plan.legs.forEach((l, i) => {
    l.rows.slice(0, cover).forEach((y) => {
      const out = flare && y === l.rows[Math.min(cover, l.rows.length) - 1] ? flare : 0;
      g.run(y, l.x0 - (i === 0 ? out : 0), l.x1 + (i === 1 ? out : 0), m);
    });
  });
}

/** Boots or socks: the last `n` leg rows plus the foot. */
function footwear(c: Ctx, m: Mat, n: number, soleMat: Mat = 'sole'): void {
  const { g, plan } = c;
  const cut = plan.sit ? Math.min(n, 1) : n;
  plan.legs.forEach((l, i) => {
    if (cut > 0) l.rows.slice(-cut).forEach((y) => g.run(y, l.x0, l.x1, m));
    const fx0 = (i === 0 ? l.x0 - 1 : l.x0) + l.footX;
    l.foot.forEach((y, k) => g.run(y, fx0, fx0 + 3, k === l.foot.length - 1 && l.foot.length > 1 ? soleMat : m, k === l.foot.length - 1 && l.foot.length > 1 ? 1 : -1));
  });
}

function hipRow(c: Ctx): number { return c.plan.hip[0]; }

function outfitBeach(c: Ctx): void {
  const { g, U } = c;
  torsoFill(c, 'top');
  sleeves(c, 'top', 16);
  g.run(14 + U, 11, 12, 'skin', 1); // crew neck
  // Hawaiian print: scattered hibiscus dots in the highlight tone.
  for (const [x, y] of [[9, 17], [14, 16], [12, 19], [8, 20], [15, 20], [10, 21], [4, 15], [19, 16]] as const) g.tint(x, y + U, 'stripe', 3);
  // Board shorts with a side panel and drawstring.
  legsFill(c, 'bot', 2, 1);
  const hy = hipRow(c);
  g.run(hy, 7, 16, 'bot', 1);
  g.set(11, hy + 1, 'white', 3); g.set(12, hy + 1, 'white', 2);
  // Side panel down the outer seam.
  c.plan.legs.forEach((l, i) => l.rows.slice(0, c.plan.sit ? 0 : 2).forEach((y, k) => g.set(i === 0 ? l.x0 - k : l.x1 + k, y, 'bot', 3)));
  // Flip-flops: bare feet, a thong strap and a sole.
  c.plan.legs.forEach((l, i) => {
    const fx0 = (i === 0 ? l.x0 - 1 : l.x0) + l.footX;
    const last = l.foot[l.foot.length - 1];
    g.run(last, fx0, fx0 + 3, 'sole', 2);
    if (l.foot.length > 1) g.set(fx0 + (i === 0 ? 2 : 1), l.foot[0], 'scarf', 2);
  });
}

function outfitVest(c: Ctx): void {
  const { g, body, U } = c;
  torsoFill(c, 'tee');
  sleeves(c, 'tee', 16);
  g.run(14 + U, 11, 12, 'skin', 1);
  // Vest over the tee, open down the middle.
  const [t0, t1] = body.torso;
  g.run(14 + U, body.shoulder[0], 9, 'top'); g.run(14 + U, 14, body.shoulder[1], 'top');
  g.set(body.armL[1], 15 + U, 'top'); g.set(body.armR[0], 15 + U, 'top');
  for (let y = 15 + U; y <= 21 + U; y++) { g.run(y, t0, 10, 'top'); g.run(y, 13, t1, 'top'); g.set(10, y, 'top', 1); g.set(13, y, 'top', 1); }
  if (body.female) { g.set(7, 21 + U, 'top'); g.set(16, 21 + U, 'top'); }
  // Pockets with flaps, a chest pocket and a lure pinned on.
  for (const x0 of [t0 + 1, t1 - 2]) { g.run(18 + U, x0, x0 + 1, 'top', 0); g.run(19 + U, x0, x0 + 1, 'top', 1); g.run(20 + U, x0, x0 + 1, 'top', 1); }
  g.run(16 + U, t1 - 2, t1 - 1, 'top', 0);
  g.set(t0 + 1, 16 + U, 'metal', 3); g.set(t0 + 1, 17 + U, 'scarf', 2);
  // Cargo shorts, belt and buckle.
  legsFill(c, 'bot', 2);
  const hy = hipRow(c);
  g.run(hy, 7, 16, 'strap', 2); g.set(11, hy, 'metal', 3); g.set(12, hy, 'metal', 2);
  if (!c.plan.sit) c.plan.legs.forEach((l, i) => { const x = i === 0 ? l.x0 : l.x1; g.set(x, l.rows[0], 'bot', 0); g.set(x, l.rows[1], 'bot', 1); });
  footwear(c, 'boot', 1);
  c.plan.legs.forEach((l) => { if (!c.plan.sit) g.set(l.x0 + 1, l.rows[l.rows.length - 1], 'boot', 3); });
}

function outfitSailor(c: Ctx): void {
  const { g, body, U } = c;
  torsoFill(c, 'top');
  sleeves(c, 'top', 19);
  // Breton stripes on every other row of the shirt.
  for (let y = 15; y <= 21; y += 2) for (let x = 3; x <= 20; x++) if (g.get(x, y + U)?.m === 'top') g.set(x, y + U, 'stripe', -1);
  // Sailor collar and a little neckerchief.
  g.run(14 + U, 9, 14, 'white', 3); g.run(14 + U, 11, 12, 'skin', 1);
  g.set(11, 15 + U, 'scarf', 2); g.set(12, 15 + U, 'scarf', 1); g.set(11, 16 + U, 'scarf', 1);
  // Overalls: full-length legs with rolled cuffs, a bib, straps and brass buttons.
  legsFill(c, 'bot', Infinity);
  if (!c.plan.sit) c.plan.legs.forEach((l) => g.run(l.rows[l.rows.length - 1], l.x0, l.x1, 'bot', 3));
  for (let y = 18 + U; y <= 21 + U; y++) g.run(y, 9, 14, 'bot');
  for (let y = 15 + U; y <= 17 + U; y++) { g.set(9, y, 'bot', 1); g.set(14, y, 'bot', 1); }
  g.set(9, 14 + U, 'bot', 1); g.set(14, 14 + U, 'bot', 1);
  g.set(9, 18 + U, 'metal', 3); g.set(14, 18 + U, 'metal', 3);
  g.run(19 + U, 11, 12, 'bot', 0); g.run(20 + U, 11, 12, 'bot', 1);
  if (body.female) { g.set(7, 21 + U, 'stripe'); g.set(16, 21 + U, 'stripe'); }
  footwear(c, 'white', 0);
}

function outfitSlicker(c: Ctx): void {
  const { g, body, U } = c;
  // Waders first: full-length legs with tall rubber boots.
  legsFill(c, 'bot', Infinity);
  footwear(c, 'boot', 3);
  c.plan.legs.forEach((l) => { const top = l.rows[l.rows.length - (c.plan.sit ? 1 : 3)]; g.run(top, l.x0, l.x1, 'boot', 3); });
  // The coat: long sleeves with cuffs, hem flaring over the hips, open at the bottom over the bib.
  torsoFill(c, 'top');
  sleeves(c, 'top', 20);
  ([0, 1] as const).forEach((side) => {
    const [x0, x1] = side === 0 ? body.armL : body.armR;
    g.run(armRows(c, side).bottom, x0, x1, 'top', 3);
  });
  const hem = c.plan.sit ? [] : [22, 23];
  for (const y of hem) g.run(y, 6, 17, 'top');
  for (const y of hem) g.set(6, y, 'top', 3);
  for (let y = 19 + U; y <= (c.plan.sit ? 21 + U : 23); y++) g.run(y, 11, 12, 'bot', y === 19 + U ? 1 : -1);
  for (let y = 15 + U; y <= 18 + U; y++) g.set(11, y, 'top', 1);
  // Horn toggles on rope loops.
  g.run(16 + U, 10, 13, 'rope', 2); g.set(11, 16 + U, 'rope', 1);
  g.run(18 + U, 10, 13, 'rope', 2); g.set(11, 18 + U, 'rope', 1);
}

function outfitSlickerHood(c: Ctx): void {
  // Hood down, rolled behind the neck: drawn before the head so the face sits in front of it.
  const { g, U } = c;
  g.run(12 + U, 7, 16, 'top', 1);
  g.run(13 + U, 7, 16, 'top', -1);
  g.set(7, 12 + U, 'top', 3);
}

function outfitWetsuit(c: Ctx): void {
  const { g, body, U } = c;
  legsFill(c, 'bot', Infinity);
  torsoFill(c, 'top');
  sleeves(c, 'top', 20);
  // Trim: shoulder yoke and side panels in the bottom color, a chest zip, knee pads.
  g.run(14 + U, body.shoulder[0], body.shoulder[1], 'bot');
  g.run(15 + U, body.armL[0], body.armL[1], 'bot'); g.run(15 + U, body.armR[0], body.armR[1], 'bot');
  for (let y = 16 + U; y <= 21 + U; y++) { g.set(body.torso[0], y, 'bot'); g.set(body.torso[1], y, 'bot'); }
  for (let y = 14 + U; y <= 18 + U; y++) g.set(11, y, 'top', 0);
  g.set(11, 14 + U, 'metal', 3);
  if (!c.plan.sit) c.plan.legs.forEach((l) => g.run(l.rows[1], l.x0, l.x1, 'top', 1));
  footwear(c, 'boot', 1);
}

function outfitWetsuitCollar(c: Ctx): void {
  const { g, U } = c;
  g.run(13 + U, 10, 13, 'bot', 1);
}

function wetsuitGoggles(c: Ctx): void {
  const { g, U } = c;
  g.run(5 + U, 6, 17, 'strap', 2);
  for (const x0 of [8, 13]) { g.run(4 + U, x0, x0 + 2, 'lens', 3); g.run(5 + U, x0, x0 + 2, 'lens', 2); g.set(x0 + 2, 5 + U, 'lens', 1); }
}

// ---------------- compose ----------------

function palette(a: AvatarSettings): Record<Mat, Ramp> {
  const top = CLOTH_COLORS[a.top]?.color ?? CLOTH_COLORS[0].color;
  const bot = CLOTH_COLORS[a.bottom]?.color ?? CLOTH_COLORS[4].color;
  const skin = SKIN_TONES[a.skin]?.color ?? SKIN_TONES[3].color;
  const hair = HAIR_COLORS[a.hairColor]?.color ?? HAIR_COLORS[0].color;
  const light = (c: number) => luminance(c) > 0.62;
  const one = (c: number): Ramp => [c, c, c, c];
  const sailorStripe = light(top) ? 0x2c3a6a : 0xf2f0e6;
  const print = light(top) ? mix(top, 0xe8604a, 0.55) : mix(top, 0xfff2c8, 0.55);
  const tee = light(top) ? 0x56708e : 0xe8e0cc;
  const outfitStripe = a.outfit === 2 ? sailorStripe : a.outfit === 0 ? print : light(bot) ? 0x2c3a6a : 0xf2f0e6;
  const boot = a.outfit === 1 ? 0x7a5232 : a.outfit === 3 ? mix(bot, 0x1a1830, 0.5) : 0x2c2c38;
  return {
    skin: ramp(skin), hair: ramp(hair), top: ramp(top), bot: ramp(bot), tee: ramp(tee),
    stripe: ramp(outfitStripe), boot: ramp(boot), sole: ramp(a.outfit === 0 ? 0x8a5a3a : 0x5a5466),
    metal: ramp(0xd8b860), rope: ramp(0xd9b27a), lens: ramp(0x7fd8e8), strap: ramp(0x2c2a38),
    white: ramp(0xf2f0e6), wrap: ramp(0xeee8d8), blush: one(mix(skin, 0xff6f6f, 0.32)),
    lip: one(mix(mix(skin, 0xd04a52, 0.45), 0x1a1830, 0.1)), ink: one(OUTLINE), scarf: ramp(a.outfit === 0 ? 0xe04a4a : 0xe0503a),
  };
}

/** Auto shading: light from the upper left, shadow on right edges and under hair or hems. */
function resolveTone(g: Grid, x: number, y: number, cell: Cell): number {
  if (cell.t !== -1) return cell.t;
  if (!AUTO_SHADE.has(cell.m)) return 2;
  const up = g.get(x, y - 1), right = g.get(x + 1, y), left = g.get(x - 1, y);
  if (up && (up.m === 'hair' || up.m === 'wrap') && cell.m === 'skin') return 1;
  if (up && cell.m === 'skin' && up.m !== 'skin' && up.m !== 'ink' && up.m !== 'blush' && up.m !== 'lip' && up.m !== 'white') return 1;
  if (!right || right.m !== cell.m) return 1;
  if (!left || (!up && cell.m !== 'skin')) return 3;
  return 2;
}

/** Paint one frame; returns RGBA pixels (FW x FH). */
export function renderFrame(a: AvatarSettings, pose: FramePose): Uint8ClampedArray {
  const g = new Grid();
  const body = a.body === 'female' ? FEMALE : MALE;
  const plan = legPlan(pose.legs);
  const U = pose.bob + (plan.sit ? 4 : 0);
  const c: Ctx = { g, a, body, U, plan, pose };

  drawHair(c, 'back');
  drawLegs(c);
  drawTorso(c);
  switch (a.outfit) {
    case 1: outfitVest(c); break;
    case 2: outfitSailor(c); break;
    case 3: outfitSlicker(c); outfitSlickerHood(c); break;
    case 4: outfitWetsuit(c); break;
    default: outfitBeach(c);
  }
  drawHead(c);
  if (a.outfit === 4) outfitWetsuitCollar(c);
  drawHair(c, 'front');
  if (a.outfit === 4) wetsuitGoggles(c);

  const pal = palette(a);
  const out = new Uint8ClampedArray(FW * FH * 4);
  const put = (x: number, y: number, col: number) => {
    const i = (y * FW + x) * 4;
    out[i] = (col >> 16) & 255; out[i + 1] = (col >> 8) & 255; out[i + 2] = col & 255; out[i + 3] = 255;
  };
  for (let y = 0; y < FH; y++) {
    for (let x = 0; x < FW; x++) {
      const cell = g.get(x, y);
      if (cell) { put(x, y, pal[cell.m][resolveTone(g, x, y, cell)]); continue; }
      if (g.get(x - 1, y) || g.get(x + 1, y) || g.get(x, y - 1) || g.get(x, y + 1)) put(x, y, OUTLINE);
    }
  }
  return out;
}
