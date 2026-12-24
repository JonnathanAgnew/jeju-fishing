// The Full Bar's drinks in pixel art: the close-up of the glass on the basalt bar top at dusk, the finished drinks as
// small icons, and the garnishes.
import type { BarGarnish, DrinkDef, DrinkId } from '../../config/barData';
import { POUR } from '../../config/barData';
import { drinkById, drinkParts, type DrinkMix, type DrinkOrder } from '../../systems/Bar';
import { bayer, ditherGradient, lerpRGB, rgb, type RGB } from '../art';
import { Px, clamp01, hash } from '../hallabong/px';

const INK = 0x1c1626, WHITE = 0xffffff, FOAM = 0xfff6e0, YUZU = 0xffd95a, STEEL = 0xb8c4d0;
const PART_FIZZ = new Set(['Soda', 'Sparkling wine', 'Sparkling grape', 'Ginger fizz']);

const mix = (a: RGB, b: RGB, t: number): RGB => lerpRGB(a, b, clamp01(t));
const lit = (c: RGB, t: number): RGB => mix(c, [255, 255, 255], t);
const dark = (c: RGB, t: number): RGB => mix(c, rgb(INK), t);
/** Which part settles deepest in each finished drink, so the glass keeps a colour of its own. */
const DEEP: Record<DrinkId, number> = { highball: 1, spritz: 1, sour: 2, mule: 2 };

/** The mixed drink's colour at height `u` (0 floor, 1 surface): all the parts together, deepest at the bottom. */
function blendAt(order: DrinkOrder): (u: number) => RGB {
  const parts = drinkParts(order);
  const sum: [number, number, number] = [0, 0, 0];
  let from = 0;
  for (const p of parts) { rgb(p.color).forEach((v, k) => { sum[k] += v * (p.line - from); }); from = p.line; }
  const even = sum.map((v) => Math.round(v / from)) as RGB;
  const deep = rgb(parts[DEEP[order.id]].color);
  return (u) => mix(deep, even, u * 1.1 - 0.05);
}

// ---------- the glass up close ----------

/** Size of the close-up in art pixels, for the canvas paintGlass draws into. */
export const BAR_ART = { w: 356, h: 196 };
/** Where the glass stands in it: the middle of its foot. The overlay lines the picture up on this point. */
export const GLASS_AT = { x: 120, y: 148 };
const HORIZON = 92, BAR_TOP = 116;

/** A glass shape: heights above its foot, and half its inside width at `u` (0 floor, 1 rim). */
interface Shape { rim: number; floor: number; half(u: number): number; }
const SHAPES: Record<DrinkDef['glass'], Shape> = {
  tall: { rim: 73, floor: 6, half: () => 17 },
  wine: { rim: 74, floor: 24, half: (u) => (u < 0.42 ? 23 * Math.sqrt(1 - ((0.42 - u) / 0.44) ** 2) : 23 - 6 * ((u - 0.42) / 0.58) ** 2) },
  coupe: { rim: 71, floor: 29, half: (u) => 31 * Math.sqrt(1 - 0.97 * (1 - u) ** 2) },
  mug: { rim: 62, floor: 6, half: () => 23 },
};

let backdrop: HTMLCanvasElement | null = null;
/** Dusk over the water and the polished basalt bar top, painted once. */
function paintBackdrop(): HTMLCanvasElement {
  const { w, h } = BAR_ART, cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = cv.getContext('2d')!;
  const sun = { x: 58, y: HORIZON - 7, r: 14 };
  ditherGradient(ctx, 0, 0, w, HORIZON, [0x2c1c44, 0x3a2452, 0x6a3260, 0xb8506a, 0xe8705a, 0xffb070], 16);
  ditherGradient(ctx, 0, HORIZON, w, BAR_TOP - HORIZON, [0xd87a68, 0x8a4668, 0x4a2a5e, 0x33204a], 9);
  ditherGradient(ctx, 0, BAR_TOP, w, h - BAR_TOP, [0x494052, 0x37303f, 0x2a2632, 0x211d28, 0x1a161f], 10);
  const p = new Px(w, h);
  for (let y = sun.y - 24; y < HORIZON; y++) for (let x = sun.x - 34; x <= sun.x + 34; x++) {
    const d = Math.hypot(x - sun.x, y - sun.y);
    if (d <= sun.r) p.set(x, y, y > sun.y + 3 ? 0xffd890 : 0xfff0c0);
    else if (d < 34 && (34 - d) / 28 > bayer(x, y)) p.set(x, y, 0xffc27a, 0.45);
  }
  // Long clouds, flat underneath and lit from below.
  for (const [cx, cy, len] of [[18, 66, 44], [96, 74, 52], [176, 58, 60], [262, 70, 70], [328, 50, 46]] as const) {
    for (let x = -len / 2; x < len / 2; x++) {
      const tall = Math.round((1 - Math.abs(x) / (len / 2)) * 3 + hash(x >> 2, cy) * 1.6);
      p.rect(cx + x, cy - tall, 1, tall, 0x7a3a66, 0.75);
      if (tall) p.set(cx + x, cy, 0xffa878);
    }
  }
  // Islets on the horizon, steep on one side.
  for (const [x0, len, tall] of [[172, 34, 13], [208, 12, 6], [4, 16, 5]] as const) for (let x = 0; x < len; x++) {
    const u = x / len, up = Math.round(tall * Math.min(1, u * 5, (1 - u) * 2.2) + hash(x >> 1, tall) * 1.4 - 0.7);
    if (up > 0) { p.rect(x0 + x, HORIZON - up, 1, up, 0x4a2850); if (u < 0.3) p.set(x0 + x, HORIZON - up, 0xc86a68); }
  }
  // The sun's path, widening toward the bar, and glints.
  for (let y = HORIZON; y < BAR_TOP - 1; y++) {
    const wide = 9 + (y - HORIZON) * 0.55;
    for (let x = Math.round(sun.x - wide); x < sun.x + wide; x++) if ((y % 2 === 0 || hash(x >> 2, y) > 0.55) && hash(x >> 2, y * 3) > 0.3) p.set(x, y, 0xffd08a, y < HORIZON + 8 ? 0.9 : 0.6);
    for (let i = 0; i < 9; i++) if (y % 3 === 1) p.rect(Math.round(hash(i, y) * w), y, 3 + (i % 3) * 2, 1, 0xf09a80, 0.4);
  }
  // Basalt: its back edge catches the sun, and it is full of small pores.
  p.rect(0, BAR_TOP - 1, w, 1, INK); p.rect(0, BAR_TOP, w, 1, 0xd88a78); p.rect(0, BAR_TOP + 1, w, 1, 0x6e5a6c);
  for (let i = 0; i < 260; i++) {
    const y = BAR_TOP + 4 + Math.floor(hash(i, 5.3) ** 0.8 * (h - BAR_TOP - 6)), x = Math.floor(hash(i * 1.7, 9.1) * w), big = y > BAR_TOP + 24 && hash(i, 2.2) > 0.72;
    p.rect(x, y, big ? 3 : 1 + Math.floor(hash(i, 4) * 2), 1, 0x15111a, 0.75);
    if (big) { p.rect(x + 1, y + 1, 3, 1, 0x15111a, 0.75); p.rect(x + 1, y + 2, 2, 1, 0x5e5468, 0.55); }
  }
  for (let y = BAR_TOP + 1; y < BAR_TOP + 50; y++) for (let x = sun.x - 22; x <= sun.x + 22; x++) {
    const k = (1 - Math.abs(x - sun.x) / 22) * (1 - (y - BAR_TOP) / 50);
    if (k * 0.9 > bayer(x, y)) p.set(x, y, 0xe89070, 0.3);
  }
  ctx.drawImage(p.canvas(), 0, 0);
  return cv;
}

/** Paint something long and round along a line from its tip. `at(u, v)` gives the colour `u` along and `v` across it. */
function along(p: Px, tipX: number, tipY: number, angle: number, len: number, half: number, at: (u: number, v: number) => number | RGB | null): void {
  const c = Math.cos(angle), s = -Math.sin(angle), r = len + half + 2;
  for (let y = Math.floor(tipY - r); y <= tipY + r; y++) for (let x = Math.floor(tipX - r); x <= tipX + r; x++) {
    const u = (x - tipX) * c + (y - tipY) * s, v = (y - tipY) * c - (x - tipX) * s;
    if (u < -1 || u > len + 1 || Math.abs(v) > half + 1) continue;
    const col = at(u, v);
    if (col !== null) p.set(x, y, col);
  }
}

/** Ink around a profile, else its shaded colour. `half` is how wide it is there. */
const rounded = (u: number, v: number, len: number, half: number, c: RGB): RGB | null => {
  if (Math.abs(v) > half + 0.5 || u < 0 || u > len) return null;
  if (Math.abs(v) > half - 0.6 || u < 1 || u > len - 1) return rgb(INK);
  return v < -half * 0.35 ? lit(c, v < -half * 0.6 ? 0.18 : 0.45) : v > half * 0.45 ? dark(c, 0.35) : c;
};

const BOTTLE = { len: 50, x: 168, foot: 152 };
/** The bottle, standing beside the glass at `tilt` 0 and pouring over it at 1. Its lip meets (lipX, lipY) there. */
function paintBottle(p: Px, tilt: number, lipX: number, lipY: number, tint: RGB): void {
  const glass = dark(tint, 0.3), half = (u: number) => (u < 17 ? 2.6 : u < 25 ? 2.6 + (u - 17) * 0.75 : 8.5);
  const angle = -Math.PI / 2 + tilt * (Math.PI / 2 + 0.2);
  const x = BOTTLE.x + (lipX - BOTTLE.x) * tilt, y = BOTTLE.foot - BOTTLE.len + (lipY - BOTTLE.foot + BOTTLE.len) * tilt;
  along(p, x, y, angle, BOTTLE.len, 9, (u, v) => {
    const c = u < 6 ? rgb(STEEL) : u > 29 && u < 43 ? rgb(u > 33 && u < 38 && Math.abs(v) < 4 ? 0x27356b : 0xf6ead0) : glass;
    return rounded(u, v, BOTTLE.len, half(u), c);
  });
}

/** The shaker: jittering beside the glass, then tipped over it at `tilt` 1. */
function paintShaker(p: Px, tilt: number, lipX: number, lipY: number, jitter: number): void {
  const len = 46, half = (u: number) => (u < 6 ? 4 : u < 14 ? 4 + (u - 6) * 0.65 : 9.2 - (u - 14) * 0.05);
  const angle = -1.15 + jitter * 0.12 + tilt * 1.35;
  const x = 158 + jitter * 3 + (lipX - 158 - jitter * 3) * tilt, y = 62 - jitter * 6 + (lipY - 62 + jitter * 6) * tilt;
  along(p, x, y, angle, len, 10, (u, v) => {
    const c = rounded(u, v, len, half(u), rgb(STEEL));
    return c && Math.abs(v) < half(u) - 0.6 && (Math.abs(u - 14) < 0.6 || Math.abs(u - 6) < 0.6) ? rgb(0x5a6474) : c;
  });
}

/** How the overlay is showing the drink between two states of its DrinkMix. Leaving it out draws the drink as it stands. */
export interface GlassLook {
  /** Level to draw while a finished pour settles on its line. */
  level?: number;
  /** The bottle: 0 standing by, 1 pouring. */
  tilt?: number;
  /** The garnish on its way down to the rim, 0-1. */
  drop?: number;
}

/** Share of the mixing the shaker spends taking the drink from the glass, and when it starts giving it back. */
const SHAKE = { empty: 0.14, back: 0.72 };
/** Art px from a garnish icon's top left to the rim it sits on. */
const SEATED: Record<BarGarnish, [number, number]> = { 'Hallabong slice': [10, 14], 'Mint sprig': [13, 17], 'Seaweed crisp': [12, 15], 'Lime wheel': [10, 14] };

/**
 * The glass as it's being made, up close. `t` is seconds, for the pour's stream and the bubbles. One art pixel is one
 * canvas pixel: size the canvas BAR_ART.w x BAR_ART.h and scale it up with CSS by a whole number of screen pixels.
 */
export function paintGlass(ctx: CanvasRenderingContext2D, drink: DrinkMix, t: number, look: GlassLook = {}): void {
  backdrop ??= paintBackdrop();
  ctx.drawImage(backdrop, 0, 0);
  const p = new Px(BAR_ART.w, BAR_ART.h), { glass, method } = drink.def, s = SHAPES[glass], { x: cx, y: foot } = GLASS_AT;
  const rim = foot - s.rim, floor = foot - s.floor, depth = floor - rim;
  const yAt = (level: number) => Math.round(floor - depth * level);
  const half = (y: number) => Math.round(s.half(clamp01((floor - y) / depth)));
  const m = drink.mixed, shaking = method === 'Shake' && m > 0 && m < 1, stirring = method === 'Stir' && m > 0 && m < 1;
  const base = look.level ?? drink.level, full = drink.parts[drink.parts.length - 1].line;
  let level = base;
  if (shaking) level = m < SHAKE.empty ? full * (1 - m / SHAKE.empty) : m < SHAKE.back ? 0 : full * ((m - SHAKE.back) / (1 - SHAKE.back));
  const mixedNow = shaking ? (m < SHAKE.back ? 0 : 1) : m;
  const top = yAt(level), wet = level > 0.004;
  const blend = blendAt(drink.order), foam = drink.order.id === 'sour' && mixedNow >= 1;

  // Colour of the drink at a pixel: layers with a dithered seam, folding into the blend as it's mixed.
  const colours = drink.parts.map((q) => rgb(q.color)), seams = drink.parts.map((q) => yAt(q.line));
  const poured = drink.scores.length;
  const drinkAt = (x: number, y: number): RGB => {
    const whirl = stirring ? Math.sin(x * 0.16 + y * 0.12 - m * 20) * 11 * m : 0;
    let i = 0;
    while (i < colours.length - 1 && i < poured && y + whirl + (bayer(x, y) - 0.5) * 4 < seams[i]) i++;
    return mixedNow > 0 ? mix(colours[i], blend((floor - y) / Math.max(1, floor - yAt(full))), mixedNow) : colours[i];
  };

  // Shadow and the light the drink throws on the stone, away from the sun.
  const wide = glass === 'wine' || glass === 'coupe' ? 16 : half(floor) + 2;
  for (let y = foot - 3; y < foot + 9; y++) for (let x = cx - wide - 4; x < cx + wide + 34; x++) {
    const d = Math.hypot((x - cx - 10 - (y - foot)) / (wide + 14), (y - foot - 1) / 6);
    if (d < 1) p.set(x, y, INK, 0.5);
    if (wet && d < 0.75 && (0.75 - d) * 1.3 > bayer(x, y)) p.set(x, y, lit(drinkAt(cx, floor - 3), 0.2), 0.6);
  }

  // Handle, stem and foot, behind the bowl.
  if (glass === 'mug') {
    for (let y = rim + 8; y < floor - 4; y++) for (let x = cx + 22; x < cx + 42; x++) {
      const d = Math.hypot((x - cx - 24) / 15, (y - (rim + floor) / 2 - 1) / 20);
      if (d < 1.03 && d > 0.66) p.set(x, y, d > 0.97 || d < 0.71 ? INK : d > 0.88 ? 0xe8f4f8 : 0x9ab4c8, d > 0.97 || d < 0.71 ? 0.8 : 0.75);
    }
  }
  if (glass === 'wine' || glass === 'coupe') {
    p.ellipse(cx, foot, 17, 3.6, INK, 0.8); p.ellipse(cx, foot - 0.5, 16, 2.6, 0x9ab4c8, 0.75); p.ellipse(cx - 2, foot - 1.4, 11, 1.2, 0xe8f4f8, 0.7);
    for (let y = floor + 1; y < foot; y++) {
      const flare = y > foot - 4 ? foot - y < 2 ? 4 : 2 : y < floor + 4 ? 3 : 1;
      p.rect(cx - flare - 1, y, flare * 2 + 3, 1, INK, 0.7); p.rect(cx - flare, y, flare * 2 + 1, 1, 0xa8c0d0); p.set(cx - flare, y, WHITE);
    }
  }
  if (glass === 'tall' || glass === 'mug') {
    const b = half(floor) + 1;
    p.rect(cx - b - 1, floor + 1, b * 2 + 3, foot - floor, INK, 0.75);
    p.rect(cx - b, floor + 1, b * 2 + 1, foot - floor, 0x9ab4c8, 0.85); p.rect(cx - b + 1, floor + 2, b * 2 - 1, 1, 0xe8f4f8, 0.8);
    p.rect(cx - b + 3, floor + 4, 7, 1, WHITE, 0.8); p.rect(cx - b, foot + 1, b * 2 + 1, 1, INK);
  }

  // Inside: thin glass above, the drink below.
  for (let y = rim; y <= floor; y++) {
    const r = half(y);
    for (let x = cx - r; x <= cx + r; x++) {
      if (wet && y >= top) {
        const c = drinkAt(x, y), side = (x - cx) / Math.max(1, r);
        p.set(x, y, side > 0.72 ? dark(c, 0.22) : side < -0.8 ? lit(c, 0.25) : c, 0.94);
      } else p.set(x, y, 0x2c2440, 0.34);
    }
    if (wet && y === top) { p.rect(cx - r, y, r * 2 + 1, 1, foam ? FOAM : WHITE, foam ? 1 : 0.6); }
    if (wet && foam && y > top && y < top + 5) for (let x = cx - r; x <= cx + r; x++) if (y < top + 3 || bayer(x, y) < 0.5) p.set(x, y, hash(x >> 1, y) > 0.8 ? 0xf0dcb0 : FOAM);
  }

  // Bubbles climb from the floor to the surface once anything fizzy is in.
  const pours = poured + (drink.pouring ? 1 : 0);
  if (wet && !foam && drink.parts.slice(0, pours).some((q) => PART_FIZZ.has(q.name)) && !(shaking && m < SHAKE.back)) for (let i = 0; i < 16; i++) {
    const rise = (t * (0.22 + hash(i, 3) * 0.25) + hash(i, 7)) % 1, y = Math.round(floor - 1 - rise * depth);
    if (y <= top + 1) continue;
    const x = Math.round(cx + (hash(i, 1) * 1.6 - 0.8) * half(y) + Math.sin(t * 3 + i) * 0.8);
    p.set(x, y, WHITE, 0.85);
    if (i % 4 === 0) { p.set(x + 1, y, WHITE, 0.5); p.set(x, y - 1, WHITE, 0.5); }
  }

  // Bar spoon, tinted where it's under the surface.
  if (stirring) {
    const sway = Math.sin(m * Math.PI * 6), bx = cx + sway * half(floor - 8) * 0.55, tx = cx + 6 + sway * 9, hi = rim - 26, lo = floor - 5;
    for (let y = hi; y <= lo; y++) {
      const x = Math.round(tx + (bx - tx) * ((y - hi) / (lo - hi))), under = y > top;
      p.rect(x - 1, y, 4, 1, INK, under ? 0.15 : 0.8); p.rect(x, y, 2, 1, y % 5 < 2 ? 0xf8fcff : STEEL, under ? 0.5 : 1);
    }
    p.ellipse(bx + 0.5, lo, 4, 3, 0xe8f4f8, 0.6); p.ellipse(tx + 0.5, hi - 1, 2, 2, STEEL);
  }

  // Walls: ink outside, a bright line down the sunny side, a cooler one on the other.
  for (let y = rim; y <= floor; y++) {
    const r = half(y), step = Math.max(1, r - half(y + 1));
    p.rect(cx - r - 2, y, 1, 1, INK, 0.75); p.rect(cx + r + 2, y, 1, 1, INK, 0.75);
    p.rect(cx - r - 1, y, step, 1, 0xfff0dc, 0.95); p.rect(cx + r + 2 - step, y, step, 1, 0xa8c4d8, 0.9);
    if (y > rim + 4 && y < floor - 5 && r > 9) { p.rect(cx - r + 3, y, 2, 1, WHITE, 0.4); if ((y - rim) % 23 > 5) p.set(cx + r - 3, y, WHITE, 0.35); }
  }
  if (glass === 'wine' || glass === 'coupe') p.rect(cx - half(floor) - 1, floor + 1, half(floor) * 2 + 3, 1, 0xa8c0d0);
  if (glass === 'mug') for (let dx = -14; dx <= 14; dx += 7) for (let y = rim + 6; y < floor - 3; y++) p.set(cx + dx, y, WHITE, 0.14);
  const rr = half(rim) + 1;
  p.rect(cx - rr + 2, rim - 1, rr * 2 - 3, 1, 0xd8e8f0, 0.7); p.rect(cx - rr, rim, rr * 2 + 1, 1, 0xfff6e8, 0.95); p.rect(cx - rr + 2, rim - 2, rr * 2 - 3, 1, INK, 0.5);

  // The line to pour to, with the full-marks band around it and a pointer beside the glass.
  const { part } = drink;
  if (part) {
    const y = yAt(part.line), win = Math.max(1, Math.round(depth * POUR.full)), r = half(y);
    for (let j = -win; j <= win; j++) p.rect(cx - half(y + j), y + j, half(y + j) * 2 + 1, 1, YUZU, 0.22);
    for (let x = cx - r - 4; x <= cx + r + 4; x += 6) { p.rect(x, y + 1, 4, 1, INK, 0.75); p.rect(x, y, 4, 1, 0xfffbe8); }
    // An ink triangle with a smaller yuzu one inside it, its tip at the end of the line.
    for (const [from, len, grow, c] of [[cx - r - 5, 10, 0.62, INK], [cx - r - 7, 7, 0.55, YUZU]] as const) for (let k = 0; k < len; k++) {
      const tall = Math.floor(k * grow);
      p.rect(from - k, y - tall, 1, tall * 2 + 1, c);
      if (c === YUZU && tall) p.rect(from - k, y - tall, 1, 1, 0xfff4b8);
    }
  }

  // Bottle or shaker, and what runs from it.
  const lip = { x: cx + 4, y: rim - 13 }, tilt = look.tilt ?? (drink.pouring ? 1 : 0);
  const stream = (c: RGB) => {
    for (let y = lip.y + 1; y < Math.min(top + 1, floor); y++) {
      const x = lip.x - 2 + (y < lip.y + 4 ? 1 : 0);
      p.rect(x - 1, y, 5, 1, INK, y < rim ? 0.55 : 0.2); for (let i = 0; i < 3; i++) p.set(x + i, y, c); p.set(x + ((y + Math.floor(t * 40)) % 7 < 4 ? 0 : 1), y, lit(c, 0.65));
    }
    for (let i = 0; i < 7; i++) { const a = (t * 5 + i * 0.37) % 1; p.set(lip.x - 1 + (i - 3) * (1 + a * 1.6), Math.min(top, floor) - Math.sin(a * Math.PI) * 4, lit(c, 0.6)); }
  };
  if (part) {
    if (drink.pouring && tilt > 0.9) stream(rgb(part.color));
    paintBottle(p, tilt, lip.x, lip.y, rgb(part.color));
  }
  if (shaking) {
    const tip = clamp01((m - SHAKE.back + 0.1) / 0.1);
    if (m > SHAKE.back) stream(blend(0.7));
    paintShaker(p, tip, lip.x, lip.y, (1 - tip) * Math.sin(m * Math.PI * 14));
  }
  ctx.drawImage(p.canvas(), 0, 0);

  if (drink.garnished) {
    const [ox, oy] = SEATED[drink.def.garnish], fall = 1 - clamp01(look.drop ?? 1), at = glass === 'coupe' ? 0.62 : glass === 'mug' ? -0.72 : 0.82;
    ctx.drawImage(garnishIcon(drink.def.garnish), Math.round(cx + half(rim) * at) - ox, rim - oy - Math.round(fall * fall * 26));
  }
}

// ---------- icons ----------

/** A cut citrus wheel: rind, pith and wedges. */
function wheel(p: Px, cx: number, cy: number, r: number, rind: number, flesh: number, bright: number): void {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d > r) continue;
    const a = ((Math.atan2(y - cy, x - cx) / Math.PI) * 4 + 8.5) % 1;
    const spoke = Math.min(a, 1 - a) * d < 0.62 || d < 1;
    p.set(x, y, d > r - 1.3 ? rind : d > r - 2.4 || spoke ? 0xfff2cc : x + y < cx + cy - 2 ? bright : flesh);
  }
}

const garnishes = new Map<BarGarnish, HTMLCanvasElement>();
/** A garnish, 20x20 px. The canvas is shared: draw from it, never into it. */
export function garnishIcon(g: BarGarnish): HTMLCanvasElement {
  const made = garnishes.get(g);
  if (made) return made;
  const p = new Px(20, 20);
  if (g === 'Hallabong slice') {
    // The knob on top is what tells a hallabong from an orange.
    p.rect(8, 1, 4, 3, 0xf08a1e); p.rect(8, 1, 2, 2, 0xffb84a); p.rect(7, 3, 6, 2, 0xf08a1e);
    wheel(p, 9.5, 10.5, 7.6, 0xf08a1e, 0xff9c2a, 0xffbc50);
  } else if (g === 'Lime wheel') wheel(p, 9.5, 9.5, 8, 0x4a9a34, 0x9ed24a, 0xc6ea74);
  else if (g === 'Mint sprig') {
    p.rect(9, 6, 2, 13, 0x2f7a40); p.rect(9, 6, 1, 13, 0x5aa858);
    // Pointed leaves in pairs, lit above the midrib: where each starts, its direction, length and half-width.
    for (const [x0, y0, dx, dy, len, wide] of [[9, 16, -0.88, -0.47, 9, 2.6], [10, 16, 0.88, -0.47, 9, 2.6], [9, 10, -0.8, -0.6, 8, 2.3], [10, 10, 0.8, -0.6, 8, 2.3], [9.5, 8, 0, -1, 7.5, 2.4]]) {
      for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
        const u = (x - x0) * dx + (y - y0) * dy, v = (y - y0) * Math.abs(dx) - (x - x0) * dy * (dx < 0 ? -1 : 1);
        if (u < 0 || u > len || Math.abs(v) > wide * Math.sin(Math.PI * (u / len) ** 0.8)) continue;
        p.set(x, y, dx && Math.abs(v) < 0.5 ? 0x2f7a40 : v < 0 ? 0x86dc78 : 0x4ab45a);
      }
    }
  } else {
    // A crisp sheet of gim, leaning, with a torn edge, an oily sheen and sesame.
    for (let y = 0; y < 17; y++) for (let x = 0; x < 11; x++) {
      if (hash(x === 0 || x === 10 ? y >> 1 : 0, y === 0 || y === 16 ? (x >> 1) + 9 : 0) > 0.72 && (x === 0 || x === 10 || y === 0 || y === 16)) continue;
      const c = (x + y) % 11 < 2 ? 0x4e8a5c : hash(x >> 1, y >> 1) > 0.6 ? 0x2f5a42 : 0x244a38;
      p.set(x + 6 - Math.floor(y / 4), y + 1, c);
    }
    for (const [x, y] of [[8, 4], [12, 7], [6, 9], [10, 12], [5, 14]]) p.rect(x, y, 2, 1, 0xf6e2ae);
  }
  p.outline(INK);
  const cv = p.canvas();
  garnishes.set(g, cv);
  return cv;
}

/** Half-widths of each small glass's bowl from its rim down, then the rows of stem and foot under it. */
const SMALL: Record<DrinkDef['glass'], { bowl: number[]; stem: number }> = {
  tall: { bowl: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], stem: 0 },
  wine: { bowl: [4, 4, 5, 5, 5, 5, 4, 2], stem: 4 },
  coupe: { bowl: [6, 6, 6, 5, 4, 2], stem: 6 },
  mug: { bowl: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], stem: 0 },
};

/** The finished drink as a small icon, 16x20 px, for tickets, the shelf and the tip popup. */
export function drinkIcon(order: DrinkOrder): HTMLCanvasElement {
  const p = new Px(16, 20), def = drinkById(order.id), { bowl, stem } = SMALL[def.glass], cx = def.glass === 'mug' ? 6 : 7, blend = blendAt(order);
  const foot = 18, rim = foot - stem - bowl.length;
  bowl.forEach((r, i) => {
    const y = rim + i;
    for (let x = cx - r; x <= cx + r; x++) {
      const c = i < 2 ? rgb(0xdcecf4) : i === 2 && order.id === 'sour' ? rgb(FOAM) : blend(1 - (i - 2) / (bowl.length - 2));
      p.set(x, y, x === cx - r + 1 ? lit(c, 0.6) : x === cx + r ? dark(c, 0.2) : c);
    }
  });
  if (stem) { p.rect(cx, foot - stem, 1, stem, 0xdcecf4); p.rect(cx - 3, foot - 1, 7, 1, 0xdcecf4); }
  else p.rect(cx - bowl[bowl.length - 1], foot - 1, bowl[bowl.length - 1] * 2 + 1, 1, 0xc0d4e0);
  if (def.glass === 'mug') { p.rect(cx + 5, rim + 2, 3, 1, 0xdcecf4); p.rect(cx + 7, rim + 3, 1, 4, 0xdcecf4); p.rect(cx + 5, rim + 7, 3, 1, 0xdcecf4); }
  const gx = def.glass === 'mug' ? cx - 2 : cx + 3;
  if (def.garnish === 'Hallabong slice') { p.ellipse(gx, rim, 2.5, 2.5, 0xf08a1e); p.ellipse(gx, rim, 1.2, 1.2, 0xffd070); p.set(gx, rim - 3, 0xf08a1e); }
  else if (def.garnish === 'Lime wheel') { p.ellipse(gx, rim, 2.5, 2.5, 0x4a9a34); p.ellipse(gx, rim, 1.2, 1.2, 0xd4f08a); }
  else if (def.garnish === 'Mint sprig') { p.rect(gx - 1, rim - 2, 1, 4, 0x3c8a44); p.rect(gx - 3, rim - 3, 2, 2, 0x5cc068); p.rect(gx, rim - 3, 2, 2, 0x5cc068); p.rect(gx - 1, rim - 5, 1, 2, 0x8ee07c); }
  else { p.rect(gx - 1, rim - 4, 3, 6, 0x2f6a4a); p.rect(gx - 1, rim - 4, 1, 6, 0x4e9a6c); p.set(gx + 1, rim - 2, 0xf6e2ae); }
  p.outline(INK);
  return p.canvas();
}
