// The cove at first light, painted as cutouts from back to front. 2D Lite stacks them; the 3D set stands the same
// cutouts at different depths. The photo is a piece of this picture, which is why the view from the door matches it.
import { COVE } from '../../config/endingData';
import { canvasOf, clamp01, type Ctx, D, dither, hash, lerp, mixRgb, noise, perPixel, type Piece, ramp, rgb, type RGB, step, stroke } from './paint';

const W = 480, H = 270, HZ = COVE.horizon;
/** Where the sun has just come up, in the gap between the far islands. */
export const SUN = { x: 243, y: HZ - 9 };

const SKY = ['#4d62a4', '#5f73b2', '#7b86bf', '#9d9ac8', '#c4aac6', '#e6b6b4', '#f7c59f', '#ffd99c', '#ffe8b4'];
export const SEA = ['#f3d9a4', '#c9dcb2', '#8fcfb6', '#5cbdac', '#38a89f', '#2a948f', '#238682', '#3a9c90', '#74c4a8', '#b4dcb8'];

export function paintSky(): HTMLCanvasElement {
  return canvasOf(W, HZ + 2, (ctx, w, h) => {
    ramp(ctx, w, 0, h, SKY);
    // Light around the sun, then the disc.
    const cx = SUN.x * D, cy = SUN.y * D, glow = [rgb('#ffe3a4'), rgb('#fff0c4')];
    for (let y = 0; y < h; y++) for (let x = cx - 150; x < cx + 150; x++) {
      const d = Math.hypot(x - cx, (y - cy) * 1.25) / 150, k = 1 - d;
      if (k <= 0 || k * k * 1.15 < dither(x, y) + 0.5) continue;
      const c = glow[k > 0.72 ? 1 : 0];
      ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},0.75)`; ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = '#fffbe6';
    for (let y = -11; y <= 11; y++) { const r = Math.round(Math.sqrt(121 - y * y)); ctx.fillRect(cx - r, cy + y, r * 2, 1); }
    // Long thin morning clouds, lit from below.
    for (const [x, y, len] of [[40, 34, 120], [300, 24, 150], [150, 60, 84], [352, 76, 96], [8, 88, 70], [214, 92, 66]]) {
      for (let i = 0; i < 5; i++) {
        const l = len * D * (1 - Math.abs(i - 2) * 0.23), off = hash(i, x) * 26;
        ctx.fillStyle = ['#8f97c6', '#a9a5cc', '#d3b4c8', '#f2c4b0', '#ffdcae'][i]; ctx.fillRect(Math.round(x * D + off), y * D + i, Math.round(l), 1);
      }
    }
  });
}

interface Rock { w: number; h: number; seed: number; /** 0 near .. 1 lost in the haze. */ haze: number; /** Peaks: [center 0..1, half width 0..1, height 0..1]. */ peaks: [number, number, number][] }
const STONE = ['#33424c', '#465660', '#5f6d72', '#7e8886', '#a39f94', '#cbb99c'].map(rgb), LEAF = ['#16332e', '#1f463a', '#2f5e44', '#4a7a4c', '#7a9a56', '#b4b468'].map(rgb), HAZE = rgb('#e9bfa9');

/** A limestone tower: sheer streaked walls, a jungle cap, trees on the ledges, and a notch where the sea has bitten it. */
function karst({ w, h, seed, haze, peaks }: Rock): HTMLCanvasElement {
  return canvasOf(w, h, (ctx, pw, ph) => {
    const top = Array.from({ length: pw }, (_, x) => {
      let up = 0;
      for (const [c, half, tall] of peaks) {
        const d = Math.abs(x / pw - c) / half;
        if (d < 1) up = Math.max(up, tall * Math.pow(1 - Math.pow(d, 3.2), 0.6));
      }
      return up <= 0 ? ph : ph - ph * up * (0.9 + noise(x / 15, 0, seed) * 0.1) + (noise(x / 4, 5, seed) - 0.5) * 9;
    });
    // Odd seeds stand left of the sun and catch it on their right face.
    const mid = pw / 2, side = seed % 2 ? 1 : -1;
    const lit = (x: number) => clamp01(0.5 + (side * (top[Math.min(pw - 1, x + 7)] - top[Math.max(0, x - 7)])) / 44);
    perPixel(ctx, pw, ph, (x, y) => {
      const d = y - top[x];
      if (d < 0) return null;
      const near = Math.min(x, pw - 1 - x) / mid, face = noise(x / 7, y / 60, seed) * 0.5 + noise(x / 2.4, y / 26, seed + 3) * 0.32 + noise(x / 26, y / 11, seed + 7) * 0.18;
      const sea = ph - y;
      if (sea < 5 && near < 0.985 && hash(x >> 2, 0, seed) < 0.85) return mixRgb(STONE[0], HAZE, haze * 0.8);
      const leafy = noise(x / 9, y / 7, seed + 11) * 0.62 + noise(x / 3, y / 3, seed + 13) * 0.38 + 0.52 * clamp01(1 - d / (ph * 0.3)) - 0.12 * clamp01((20 - sea) / 12);
      let c: RGB;
      if (leafy > 0.62) c = LEAF[step(6, clamp01(0.1 + noise(x / 3.2, y / 2.6, seed + 17) * 0.62 + lit(x) * 0.34 - (d < 2 ? -0.15 : 0)), x, y)];
      else c = STONE[step(6, clamp01(face * 0.86 + lit(x) * 0.42 - 0.14), x, y)];
      return mixRgb(c, HAZE, haze + 0.12 * clamp01(1 - sea / ph));
    });
  });
}
const rock = (x: number, foot: number, o: Rock): Piece => ({ canvas: karst(o), x, foot });

/** Far islands on the horizon, hazy and small. The sun is in the gap between the third and the fourth. */
export const paintFar = (): Piece[] => [
  rock(96, HZ + 1, { w: 56, h: 26, seed: 21, haze: 0.62, peaks: [[0.3, 0.24, 0.8], [0.62, 0.3, 1]] }),
  rock(152, HZ + 1, { w: 44, h: 17, seed: 24, haze: 0.7, peaks: [[0.5, 0.46, 1], [0.8, 0.2, 0.7]] }),
  rock(198, HZ + 1, { w: 36, h: 25, seed: 27, haze: 0.5, peaks: [[0.36, 0.3, 1], [0.72, 0.26, 0.66]] }),
  rock(256, HZ + 1, { w: 50, h: 29, seed: 32, haze: 0.46, peaks: [[0.24, 0.2, 0.62], [0.58, 0.3, 1], [0.86, 0.14, 0.5]] }),
  rock(306, HZ + 1, { w: 60, h: 21, seed: 36, haze: 0.62, peaks: [[0.4, 0.4, 1]] }),
];
/** The arms of the lagoon. */
export const paintNear = (): Piece[] => [
  rock(88, 163, { w: 54, h: 66, seed: 43, haze: 0.2, peaks: [[0.34, 0.32, 1], [0.7, 0.28, 0.56]] }),
  rock(-22, 176, { w: 128, h: 150, seed: 41, haze: 0.05, peaks: [[0.3, 0.32, 1], [0.62, 0.24, 0.74], [0.86, 0.14, 0.34]] }),
  rock(300, 168, { w: 64, h: 74, seed: 46, haze: 0.18, peaks: [[0.3, 0.26, 0.6], [0.7, 0.3, 1]] }),
  rock(346, 184, { w: 150, h: 162, seed: 50, haze: 0.04, peaks: [[0.2, 0.2, 0.7], [0.52, 0.3, 1], [0.86, 0.24, 0.84]] }),
];

export function paintLagoon(): Piece {
  const h = H - HZ;
  return { x: 0, foot: H, canvas: canvasOf(W, h, (ctx, w, ph) => {
    const cols = SEA.map(rgb), sun = rgb('#fff0c0'), green = rgb('#1f5a52');
    perPixel(ctx, w, ph, (x, y) => {
      const k = y / ph, wave = noise(x / 34, y / 3.2, 61);
      let c = cols[step(cols.length, clamp01(Math.pow(k, 0.72) + (wave - 0.5) * 0.12), x, y)];
      // The cliffs lie on the water, broken by the ripples.
      const wx = x / D, shade = Math.max(clamp01((104 - wx) / 70), clamp01((wx - 312) / 60)) * clamp01(1 - k * 1.7);
      if (shade > 0 && noise(x / 18, y / 1.6, 67) * 0.8 + 0.1 < shade) c = mixRgb(c, green, 0.55);
      // The sun's road, wide at the horizon and breaking up as it comes in.
      const off = Math.abs(wx - SUN.x - (wave - 0.5) * 7), road = 5 + k * 15;
      if (off < road && noise(x / 9, y / 1.3, 71) > 0.42 + k * 0.42 + (off / road) * 0.24) c = mixRgb(c, sun, 0.85 - k * 0.5);
      return c;
    });
    ctx.fillStyle = 'rgba(255,240,200,0.85)'; ctx.fillRect(0, 0, w, 1);
  }) };
}

/** Where the sand meets the water at x. */
export const shoreline = (x: number): number => 213 - 5 * Math.sin((x - 120) / 62) + clamp01((190 - x) / 80) ** 2 * 62;

export function paintBeach(): Piece {
  const y0 = 200, h = H - y0;
  return { x: 0, foot: H, canvas: canvasOf(W, h, (ctx, w, ph) => {
    const sand = ['#b98f66', '#cfa678', '#e2be8c', '#efd3a2', '#f9e6bf'].map(rgb), wet = rgb('#a98b6a'), foam = rgb('#f6fff4'), grass = ['#2c5038', '#46703f', '#6f9448', '#a5b25a'].map(rgb);
    perPixel(ctx, w, ph, (x, y) => {
      const wx = x / D, wy = y0 + y / D, d = wy - shoreline(wx) + (noise(x / 14, 0, 81) - 0.5) * 3;
      if (d < 0) return null;
      if (d < 1.1) return hash(x >> 1, y >> 1, 82) < 0.86 ? foam : null;
      if (d < 5.5) return mixRgb(wet, sand[2], clamp01(d / 5.5) * 0.7 + dither(x, y) * 0.12);
      // Tufts of beach grass gather under the house and along the bottom of the picture.
      const wild = clamp01((wx - 318) / 60) * clamp01((wy - 225) / 5) + clamp01((wy - 254) / 16) * 0.95;
      if (noise(x / 8, y / 5, 83) * 0.7 + hash(x, y >> 2, 84) * 0.3 < wild * 0.72) return grass[step(4, noise(x / 2, y / 6, 85), x, y)];
      const dune = 0.62 + (noise(x / 40, y / 8, 86) - 0.5) * 0.5 + (hash(x, y, 87) - 0.5) * 0.16 - clamp01((wy - 236) / 40) * 0.34;
      return sand[step(5, dune, x, y)];
    });
    // Shells, a bit of driftwood and yesterday's tide line.
    const at = (x: number, y: number) => [Math.round(x * D), Math.round((y - y0) * D)] as const;
    for (let i = 0; i < 26; i++) { const x = 150 + hash(i, 1, 90) * 300, y = 222 + hash(i, 2, 90) * 30, [a, b] = at(x, y); ctx.fillStyle = hash(i, 3, 90) < 0.5 ? '#fff3dc' : '#c08a72'; ctx.fillRect(a, b, 2, 1); }
    stroke(ctx, [at(306, 238), at(318, 233), at(332, 237)] as unknown as [number, number][], 4, 2, '#8a6a50'); stroke(ctx, [at(306, 237.4), at(318, 232.4), at(330, 236)] as unknown as [number, number][], 1, 1, '#c8a884');
  }) };
}

/** A coconut palm leaning toward the light. The crown is painted after the trunk. */
function palm(seed: number, lean: number): HTMLCanvasElement {
  return canvasOf(84, 116, (ctx, w, h) => {
    const fx = w / 2 - lean * D, tx = w / 2 + lean * D * 0.4, ty = 46, foot: [number, number] = [fx, h - 2], bend: [number, number] = [fx - lean * D * 0.5, h * 0.55], tip: [number, number] = [tx, ty];
    stroke(ctx, [foot, bend, tip], 11, 6, '#3f2f2c'); stroke(ctx, [foot, bend, tip], 8, 4, '#7c6250');
    stroke(ctx, [[fx - 2, h - 2], [bend[0] - 2, bend[1]], [tx - 1, ty]], 3, 1, '#b4926c');
    for (let i = 4; i < 34; i++) { const t = i / 34, u = 1 - t; ctx.fillStyle = '#4e3b34'; ctx.fillRect(Math.round(u * u * foot[0] + 2 * u * t * bend[0] + t * t * tip[0]) - 3, Math.round(u * u * foot[1] + 2 * u * t * bend[1] + t * t * tip[1]), 6, 1); }
    const frond = (a: number, len: number, tone: string[]) => {
      const n = 46, ex = Math.cos(a) * len, rise = Math.sin(a) * len * 0.62;
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = tx + ex * t, y = ty - rise * t + 34 * t * t * (0.7 + Math.abs(Math.cos(a)) * 0.6), hang = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 15 + 1;
        for (let k = 0; k < hang; k++) {
          if (k > 4 && (i + (k >> 2)) % 3 === 0) continue;
          ctx.fillStyle = tone[Math.min(tone.length - 1, k < 1 ? 0 : 1 + Math.floor((k / hang) * (tone.length - 1) + dither(i, k) * 0.8))];
          ctx.fillRect(Math.round(x + (ex > 0 ? 1 : -1) * k * 0.34), Math.round(y + k * 0.86), 1, 1);
        }
      }
    };
    const back = ['#2f5e44', '#1f463a', '#16332e'], front = ['#d8cc78', '#7a9a56', '#4a7a4c', '#2f5e44', '#1f463a'];
    for (let i = 0; i < 6; i++) frond(0.2 + i * 0.55 + hash(i, 0, seed) * 0.24, 62 + hash(i, 1, seed) * 12, back);
    for (let i = 0; i < 7; i++) frond(-0.42 + i * 0.66 + hash(i, 2, seed) * 0.2, 56 + hash(i, 3, seed) * 20, front);
    for (const [dx, dy] of [[-5, 3], [1, 6], [5, 2]]) { ctx.fillStyle = '#4e3226'; ctx.fillRect(tx + dx - 3, ty + dy - 2, 6, 6); ctx.fillStyle = '#8c5c3c'; ctx.fillRect(tx + dx - 2, ty + dy - 2, 3, 2); }
  });
}
export const paintPalms = (): Piece[] => [
  { canvas: palm(101, -9), x: COVE.palms[0] - 51, foot: 229 },
  { canvas: palm(104, 9), x: COVE.palms[1] - 33, foot: 230 },
];

/** Woven hammock slung between the palms; `sag` is deeper with someone in it. `front` is the edge drawn over them. */
export function paintHammock(sag: number, front: boolean): HTMLCanvasElement {
  const { x0, x1 } = COVE.hammock, w = x1 - x0;
  return canvasOf(w, sag + 14, (ctx, pw) => {
    const from = 13 * D, to = pw - 13 * D, y = (x: number) => Math.sin((x / pw) * Math.PI) * sag * D;
    for (let x = 0; x < pw; x++) {
      const yy = Math.round(y(x)) + 4;
      if (x < from || x > to) {
        const k = x < from ? x / from : (pw - x) / from;
        ctx.fillStyle = '#efe0c0';
        for (const side of [-1, 0, 1]) if (!front || side > 0) ctx.fillRect(x, Math.round(yy + side * k * 5), 1, 1);
        continue;
      }
      const u = (x - from) / (to - from), belly = Math.round(5 + Math.sin(u * Math.PI) * 8);
      for (let k = 0; k < belly; k++) {
        if (front && k < belly * 0.5) continue;
        const stripe = Math.floor(u * 22) % 4;
        ctx.fillStyle = k === 0 ? '#fff3d8' : k > belly - 3 ? '#8e3f3a' : ['#d8654e', '#f0dcb4', '#3c8f8c', '#f0dcb4'][stripe];
        if ((x + k) % 5 === 0) ctx.fillStyle = 'rgba(70,36,40,0.55)';
        ctx.fillRect(x, yy - 4 + k, 1, 1);
      }
    }
  });
}
/** The hammock hanging empty, as it is in the photo. */
export const emptyHammock = (): Piece => ({ canvas: paintHammock(COVE.hammock.sag, false), x: COVE.hammock.x0, foot: COVE.hammock.y + COVE.hammock.sag + 12 });

const WOOD = ['#3a2a28', '#5a4034', '#7c5a42', '#a07a54', '#c89c6a'];
function boards(ctx: Ctx, x: number, y: number, w: number, h: number, gap: number, seed: number): void {
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
    const edge = i % gap === 0;
    ctx.fillStyle = edge ? WOOD[0] : WOOD[1 + Math.floor(clamp01(noise(i / 3 + Math.floor(i / gap) * 9, j / 16, seed) * 0.9) * 3)];
    ctx.fillRect(x + i, y + j, 1, 1);
  }
}

/** The jetty, seen from the side. */
export function paintJetty(): Piece {
  const { x0, x1, deck } = COVE.jetty, w = x1 - x0;
  return { x: x0, foot: deck + 34, canvas: canvasOf(w, 34, (ctx, pw) => {
    for (let x = 6; x < pw - 8; x += 44) {
      ctx.fillStyle = WOOD[0]; ctx.fillRect(x, 8, 8, 44); ctx.fillStyle = WOOD[2]; ctx.fillRect(x + 1, 8, 3, 44); ctx.fillStyle = '#2c4a42'; ctx.fillRect(x, 34, 8, 18);
      for (let y = 52; y < 68; y += 2) { ctx.fillStyle = `rgba(20,60,58,${0.5 - (y - 52) * 0.028})`; ctx.fillRect(x + ((y >> 1) % 2 ? 1 : -1), y, 8, 1); }
    }
    boards(ctx, 0, 0, pw, 4, 12, 111);
    ctx.fillStyle = '#e8c890'; ctx.fillRect(0, 0, pw, 1);
    for (let x = 0; x < pw; x += 12) { ctx.fillStyle = WOOD[1]; ctx.fillRect(x, 4, 11, 5); ctx.fillStyle = WOOD[3]; ctx.fillRect(x, 4, 11, 1); }
    ctx.fillStyle = WOOD[0]; ctx.fillRect(0, 9, pw, 2);
  }) };
}

/** Size of the photo pinned by the door, in world units. */
const PINNED = { w: 11, h: 13 };
/** A small stilt house under palm thatch, with a light on. `photo` is pinned by the door. */
export function paintHouse(photo: HTMLCanvasElement): Piece {
  const { x: hx, floor, w, door, frame } = COVE.house, y0 = 124, foot = 236;
  return { x: hx - 12, foot, canvas: canvasOf(w + 24, foot - y0, (ctx) => {
    const X = (v: number) => Math.round((v - hx + 12) * D), Y = (v: number) => Math.round((v - y0) * D), S = (v: number) => Math.round(v * D);
    const fill = (c: string, x: number, y: number, fw: number, fh: number) => { ctx.fillStyle = c; ctx.fillRect(X(x), Y(y), S(fw), S(fh)); };
    // Stilts, with the shade under the floor.
    fill('rgba(28,30,40,0.6)', hx + 6, floor + 4, w - 10, 12);
    for (const px of [hx + 6, hx + 38, hx + 70, hx + w - 8]) { fill(WOOD[0], px, floor + 3, 4, 17); fill(WOOD[2], px, floor + 3, 1.5, 17); }
    // Wall of split bamboo.
    boards(ctx, X(hx + 8), Y(172), S(w - 16), S(floor - 172), 9, 121);
    fill(WOOD[0], hx + 8, 172, w - 16, 2.5); fill(WOOD[0], hx + 7, 172, 3, floor - 172); fill(WOOD[0], hx + w - 10, 172, 3, floor - 172);
    // The window, lit.
    const wx = hx + 14;
    fill(WOOD[0], wx, 183, 19, 17); fill('#ffb95a', wx + 1.5, 184.5, 16, 14); fill('#ffe09a', wx + 3, 186, 8, 9); fill('#fff6d4', wx + 5, 188, 3.5, 4.5);
    fill(WOOD[1], wx + 9, 184.5, 1, 14); fill(WOOD[1], wx + 1.5, 191, 16, 1); fill('#d8654e', wx + 1.5, 184.5, 3, 9); fill('#b84a3e', wx + 14.5, 184.5, 3, 9); fill(WOOD[3], wx - 1, 199.5, 21, 1.5);
    // The door stands open a hand's width on the light inside.
    fill(WOOD[0], door - 9.5, 179, 19, floor - 179); fill('#ffc766', door - 8, 181, 16, floor - 181); fill('#ffe9b0', door - 7, 186, 4, floor - 188);
    boards(ctx, X(door - 3), Y(181), S(11), S(floor - 181), 7, 131); fill('#5c8f8a', door - 3, 181, 11, 1); fill('#ffdf90', door - 1, 199, 1.5, 1.5);
    // Porch boards and two steps down to the sand.
    fill(WOOD[3], hx - 2, floor, w + 4, 1.5); fill(WOOD[1], hx - 2, floor + 1.5, w + 4, 2.5); fill('#e8c890', hx - 2, floor, w + 4, 0.5);
    fill(WOOD[3], hx - 6, floor + 4.5, 7, 1); fill(WOOD[1], hx - 6, floor + 5.5, 7, 2); fill(WOOD[3], hx - 11, floor + 8.5, 7, 1); fill(WOOD[1], hx - 11, floor + 9.5, 7, 2);
    // Thatch: courses of palm leaf with ragged hems.
    const ridge = 133, eave = 176, cx = hx + w / 2;
    for (let y = Y(ridge); y < Y(eave); y++) {
      const k = (y - Y(ridge)) / (Y(eave) - Y(ridge)), half = lerp(31, w / 2 + 9, Math.pow(k, 0.86)) * D, course = (y - Y(ridge)) % 17;
      for (let x = Math.round(X(cx) - half); x < X(cx) + half; x++) {
        const rag = hash(x >> 1, Math.floor((y - Y(ridge)) / 17), 141) * 7;
        const tone = noise(x / 2.2, y / 13, 142) * 0.6 + (course < 3 ? 0.34 : 0.14) - (course > 16 - rag ? 0.4 : 0) - k * 0.06 + (X(cx) - x) / (w * D) * 0.2;
        if (y > Y(eave) - 1 - rag) continue;
        ctx.fillStyle = ['#3e2c2a', '#614433', '#8a6644', '#b08a58', '#d8b676'][step(5, tone, x, y)]; ctx.fillRect(x, y, 1, 1);
      }
    }
    fill('#5a4034', cx - 32, ridge - 2, 64, 3); fill('#b08a58', cx - 32, ridge - 2, 64, 1);
    // A lantern under the eave, and what is pinned by the door.
    fill('#241c22', door + 28, 176, 1, 4); fill('#241c22', door + 26, 180, 5, 7); fill('#ffd27a', door + 27, 181, 3, 5); fill('#fff6d4', door + 28, 182, 1, 3);
    drawPinned(ctx, photo, X(frame.x - PINNED.w / 2), Y(frame.y - PINNED.h / 2));
  }) };
}
function drawPinned(ctx: Ctx, photo: HTMLCanvasElement, x: number, y: number): void {
  const w = PINNED.w * D, h = PINNED.h * D;
  ctx.fillStyle = 'rgba(20,14,20,0.45)'; ctx.fillRect(x + 1, y + 2, w, h);
  ctx.fillStyle = '#f6efe0'; ctx.fillRect(x, y, w, h);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(photo, x + 2, y + 2, w - 4, w - 4); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#4a4a62'; ctx.fillRect(x + 4, y + h - 4, w - 9, 1);
  ctx.fillStyle = '#c23a34'; ctx.fillRect(x + w / 2 - 1, y - 1, 2, 2);
}

/** The cove with nobody in it, in one picture (without the house, the jetty or the boat, which the photo can't see). */
export function paintEmptyCove(): HTMLCanvasElement {
  return canvasOf(W, H, (ctx) => {
    ctx.drawImage(paintSky(), 0, 0);
    for (const p of [...paintFar(), paintLagoon(), ...paintNear(), paintBeach(), ...paintPalms(), emptyHammock()]) {
      ctx.drawImage(p.canvas, Math.round(p.x * D), Math.round(p.foot * D) - p.canvas.height);
    }
  });
}
