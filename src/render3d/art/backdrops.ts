// Painted backdrops for Option A (some panels double as distant scenery in Option B).
import { bayer, ditherGradient } from '../../ui/art';
import { type Canvas, type Ctx, hex, makeCanvas, planks, rng, speckle } from './sprites';

/** Gaussian-ish blur at native pixel size. Shown with linear filtering it reads as out-of-focus art. */
export function blurred(src: Canvas, r: number, passes = 2): Canvas {
  const w = src.width, h = src.height;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d')!;
  const img = src.getContext('2d')!.getImageData(0, 0, w, h);
  let a = new Float32Array(w * h * 4), b = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { const al = img.data[i * 4 + 3] / 255; for (let k = 0; k < 3; k++) a[i * 4 + k] = img.data[i * 4 + k] * al; a[i * 4 + 3] = al; }
  const run = (n: number, m: number, at: (i: number, j: number) => number) => {
    for (let j = 0; j < m; j++) for (let k = 0; k < 4; k++) {
      let sum = 0;
      const g = (i: number) => a[at(Math.max(0, Math.min(n - 1, i)), j) * 4 + k];
      for (let i = -r; i <= r; i++) sum += g(i);
      for (let i = 0; i < n; i++) { b[at(i, j) * 4 + k] = sum / (2 * r + 1); sum += g(i + r + 1) - g(i - r); }
    }
    [a, b] = [b, a];
  };
  for (let p = 0; p < passes; p++) { run(w, h, (i, j) => j * w + i); run(h, w, (i, j) => i * w + j); }
  for (let i = 0; i < w * h; i++) { const al = a[i * 4 + 3]; for (let k = 0; k < 3; k++) img.data[i * 4 + k] = al > 0 ? a[i * 4 + k] / al : 0; img.data[i * 4 + 3] = al * 255; }
  ctx.putImageData(img, 0, 0);
  return out;
}

const rect = (ctx: Ctx, x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
function disc(ctx: Ctx, cx: number, cy: number, r: number, c: string): void {
  ctx.fillStyle = c;
  for (let y = -r; y <= r; y++) { const s = Math.floor(Math.sqrt(r * r - y * y)); ctx.fillRect(cx - s, cy + y, s * 2 + 1, 1); }
}
/** Height of Seongsan Ilchulbong: steep ridged sides, flat crater rim. */
export const seongsan = (x: number, cx: number, half: number, h: number): number => {
  const d = Math.abs(x - cx) / half;
  if (d > 1) return 0;
  return Math.max(0, h * (d < 0.42 ? 0.94 + 0.06 * Math.cos(d * 30) : Math.pow(Math.max(0, 1 - (d - 0.42) / 0.58), 0.7)) + (d > 0.42 ? Math.sin(x * 1.3) * 1.2 : 0));
};
export const hallasan = (x: number, cx: number, half: number, h: number): number => {
  const d = (x - cx) / half;
  return Math.abs(d) > 1 ? 0 : h * Math.pow(Math.cos((d * Math.PI) / 2), 1.6);
};
function hill(ctx: Ctx, base: number, f: (x: number) => number, top: string, body: string): void {
  for (let x = 0; x < ctx.canvas.width; x++) {
    const h = Math.round(f(x)); if (h <= 0) continue;
    rect(ctx, x, base - h, 1, h, body); rect(ctx, x, base - h, 1, Math.min(h, 2 + (x * 7) % 3), top);
  }
}

export const SUNSET = [0x2a2a5e, 0x45397a, 0x7a447e, 0xb0527c, 0xdc6a6e, 0xf4935e, 0xf9b466, 0xfcc878];
export const NIGHT = [0x07081f, 0x0f1236, 0x1d1b4a, 0x3a2f6c, 0x5a4680];
export const W = 640, H = 270;

// ---------- harbor ----------
export function harborSky(): Canvas {
  return makeCanvas(W, H, (ctx) => {
    const hz = 128;
    ditherGradient(ctx, 0, 0, W, hz, SUNSET, 22);
    const r = rng(8);
    for (let i = 0; i < 17; i++) {
      const y = 18 + i * 5.6, x = r() * W, len = 60 + r() * 120;
      for (let k = 0; k < 5; k++) rect(ctx, x + k * 9 - 20, y + k, len - k * 22, 1, k < 2 ? '#ffb27a' : k < 4 ? '#c9607e' : '#7d4680');
    }
    disc(ctx, 250, 108, 22, '#ffd98a'); disc(ctx, 250, 108, 18, '#fff3c8');
    hill(ctx, hz, (x) => hallasan(x, 500, 250, 40), '#9c5580', '#7a4478');
    hill(ctx, hz, (x) => seongsan(x, 96, 74, 34), '#7c4272', '#55325f');
    ditherGradient(ctx, 0, hz, W, H - hz, [0xf4a46c, 0xd07064, 0xa8567c, 0x6a4380, 0x3e3468, 0x25244e], 20);
    rect(ctx, 0, hz, W, 1, '#ffe2a4');
  });
}

const GLYPHS: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', E: '111100110100111', G: '011100101101011', H: '101101111101101',
  I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', O: '010101101101010', P: '110101110100100', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101011', Y: '101101010010010', N: '110101101101101', "'": '010010000000000', '&': '010101010101011', ' ': '000000000000000',
};
export function label(ctx: Ctx, s: string, x: number, y: number, c: string, k = 1): void {
  [...s].forEach((ch, i) => [...(GLYPHS[ch] ?? GLYPHS[' '])].forEach((b, j) => { if (b === '1') rect(ctx, x + (i * 4 + (j % 3)) * k, y + Math.floor(j / 3) * k, k, k, c); }));
}
export const labelWidth = (s: string, k = 1): number => (s.length * 4 - 1) * k;

export const WOOD: [string, string, string, string] = ['#9a6844', '#7a4e34', '#6a4230', '#3a2424'];
export const DARKWOOD: [string, string, string, string] = ['#5e3c34', '#4a2e2c', '#3e2628', '#22161c'];

function thatch(ctx: Ctx, x: number, y: number, w: number, h: number, flare: number, seed: number): void {
  const r = rng(seed);
  for (let j = 0; j < h; j++) {
    const s = Math.round((j / h) * flare);
    for (let i = -s; i < w + s; i++) {
      const v = r() + (j % 6 === 5 ? -0.45 : 0) + (1 - j / h) * 0.25;
      rect(ctx, x + i, y + j, 1, 1, v < 0.15 ? '#5a3a24' : v < 0.55 ? '#a8743a' : v < 0.95 ? '#cc9a4a' : '#eec46a');
    }
  }
  for (let i = -flare; i < w + flare; i++) if (r() < 0.75) rect(ctx, x + i, y + h, 1, 1 + r() * 4, r() < 0.5 ? '#8a5c30' : '#5a3a24');
}

export function signboard(text: string, k = 1): Canvas {
  const w = labelWidth(text, k) + 10 * k, h = 5 * k + 8 * k;
  return makeCanvas(w, h, (ctx) => {
    rect(ctx, 0, 0, w, h, '#1c1218'); rect(ctx, 1, 1, w - 2, h - 2, '#8a5a38'); rect(ctx, 2 * k, 2 * k, w - 4 * k, h - 4 * k, '#21353a');
    label(ctx, text, 5 * k, 4 * k, '#ffe9a8', k);
  });
}

/** The Beach Grill shack, front on. Feet at the canvas bottom. */
export function shackFront(): Canvas {
  return makeCanvas(176, 112, (ctx) => {
    const wall = planks(WOOD, 64, 64, 7, 5);
    for (let x = 24; x < 152; x += 64) ctx.drawImage(wall, 0, 0, Math.min(64, 152 - x), 64, x, 46, Math.min(64, 152 - x), 64);
    rect(ctx, 24, 46, 128, 7, 'rgba(30,14,24,.5)');
    // Serving window: a lit kitchen
    rect(ctx, 40, 54, 78, 34, '#1c1218');
    ditherGradient(ctx, 42, 56, 74, 30, [0xffd27a, 0xf39a2b, 0xb4561e], 7);
    rect(ctx, 42, 68, 74, 2, '#7a3c18');
    [0xe0402a, 0xf4f7fb, 0x7cc456, 0xf5d94a, 0x3fc6c0, 0xe86a8a].forEach((c, i) => { rect(ctx, 46 + i * 12, 61, 6, 7, '#4a2412'); rect(ctx, 47 + i * 12, 62, 4, 6, hex(c)); });
    rect(ctx, 34, 86, 90, 5, '#1c1218'); rect(ctx, 35, 87, 88, 3, '#d29a5c');
    // Noren curtain
    for (let i = 0; i < 6; i++) { rect(ctx, 42 + i * 12.4, 56, 11, 8 + (i % 2), i % 2 ? '#e8e2d0' : '#c8402e'); }
    // Door
    rect(ctx, 126, 60, 20, 50, '#1c1218'); rect(ctx, 128, 62, 16, 48, '#3f8f8c'); rect(ctx, 130, 65, 12, 14, '#ffcf7a'); rect(ctx, 135, 65, 1, 14, '#2a5a5c'); rect(ctx, 140, 88, 2, 2, '#f5d94a');
    thatch(ctx, 26, 10, 124, 34, 20, 7);
    rect(ctx, 26, 8, 124, 4, '#6a4428'); rect(ctx, 26, 8, 124, 1, '#d8a85a');
    const sign = signboard('BEACH GRILL');
    ctx.drawImage(sign, 58, 28);
  });
}

/** Plank pier seen from the side: deck on top, pilings below. */
export function pierSide(w: number, h: number): Canvas {
  return makeCanvas(w, h, (ctx) => {
    for (let x = 6; x < w; x += 46) {
      rect(ctx, x - 1, 8, 9, h, '#1c1218'); rect(ctx, x, 8, 7, h, '#5a3a30'); rect(ctx, x, 8, 2, h, '#8a5c44');
      for (let y = 12; y < h; y += 5) rect(ctx, x + 3, y, 3, 1, '#40282a');
      rect(ctx, x, h - 7, 7, 7, '#2e3a38'); rect(ctx, x, h - 9, 7, 2, '#4c6a50');
    }
    rect(ctx, 0, 0, w, 11, '#1c1218');
    for (let x = 0; x < w; x += 13) { rect(ctx, x, 1, 12, 4, (x / 13) % 3 ? '#b07a4e' : '#c08a5a'); rect(ctx, x, 1, 12, 1, '#e4ae74'); rect(ctx, x, 5, 12, 5, (x / 13) % 2 ? '#7a4e34' : '#6c432f'); }
  });
}

/** Basalt headland with moss, a grass top and hexagonal column faces. */
export function headland(w: number, h: number): Canvas {
  return makeCanvas(w, h, (ctx) => {
    for (let i = 0, x = 0; x < w; i++) {
      const cw = 8 + (i * 5) % 4;
      const t = x / w;
      const top = Math.round(12 + t * t * 40 + Math.sin(i * 2.1) * 4);
      rect(ctx, x, top, cw, h - top, '#1b1822'); rect(ctx, x + 1, top, cw - 2, h - top, '#453f50'); rect(ctx, x + 1, top, 2, h - top, '#6e6678');
      for (let y = top + 9; y < h; y += 13 + (i % 4)) rect(ctx, x + 1, y, cw - 2, 1, '#1b1822');
      if (t < 0.72) { rect(ctx, x, top - 3, cw, 4, '#3c6a42'); rect(ctx, x, top - 4, cw, 2, '#7fae52'); if (i % 3 === 0) rect(ctx, x + 3, top - 6, 2, 2, '#f5d94a'); }
      x += cw;
    }
  });
}

// ---------- fishing ----------
export const SURFACE = 84;
export function seaColumn(depth: number): Canvas {
  return makeCanvas(W, SURFACE + depth, (ctx) => {
    ditherGradient(ctx, 0, 0, W, SURFACE, [0x3582c4, 0x5fa8d8, 0x92c8e0, 0xe8cfa6], 14);
    ditherGradient(ctx, 0, SURFACE, W, depth, [0x2fb0b0, 0x2098a8, 0x197f9c, 0x1b6a9c, 0x1b4a86, 0x1a2f68, 0x151c48, 0x0d0f2c, 0x07081c], 40);
  });
}
export function coastline(): Canvas {
  return makeCanvas(W, SURFACE, (ctx) => {
    for (const [x, y, w] of [[90, 22, 80], [300, 14, 60], [470, 30, 100]]) for (let k = 0; k < 9; k++) rect(ctx, x + Math.abs(k - 3) * 6, y + k, w - Math.abs(k - 3) * 12, 1, k < 5 ? '#ffffff' : '#d6e6f0');
    hill(ctx, SURFACE, (x) => hallasan(x, 200, 240, 34), '#a4bcd2', '#8aa6c2');
    hill(ctx, SURFACE, (x) => seongsan(x, 510, 70, 30), '#6f9a78', '#56786e');
  });
}
/** Sea-cave walls down both sides. `inset` pushes them toward the middle. */
export function trenchWalls(h: number, inset: number, cols: [string, string, string], seed: number): Canvas {
  const r = rng(seed);
  return makeCanvas(W, h, (ctx) => {
    for (const side of [0, 1]) {
      let y = 0;
      while (y < h) {
        const hh = 10 + Math.floor(r() * 16);
        const t = y / h;
        const reach = inset + 20 * Math.sin(y * 0.018 + side * 2 + seed) + t * 26 + r() * 10 - Math.max(0, 70 - y) * 1.1;
        for (let i = 0; i < reach; i += 9) {
          const cut = i + 9 > reach ? Math.floor(r() * hh * 0.5) : 0;
          const x = side ? W - i - 9 : i;
          rect(ctx, x, y + cut, 9, hh - cut, cols[0]); rect(ctx, x + 1, y + cut, 7, hh - cut - 1, cols[1]); rect(ctx, side ? x + 1 : x + 6, y + cut, 2, hh - cut - 1, cols[2]);
        }
        y += hh;
      }
    }
  });
}
export function seaFloor(): Canvas {
  return makeCanvas(W, 60, (ctx) => {
    for (let x = 0; x < W; x++) {
      const h = Math.round(26 + Math.sin(x * 0.03) * 7 + Math.sin(x * 0.11) * 3);
      rect(ctx, x, 60 - h, 1, h, '#231d38'); rect(ctx, x, 60 - h, 1, 2, '#5a4c7e'); if ((x * 13) % 7 === 0) rect(ctx, x, 66 - h, 2, 1, '#38305a');
    }
    for (const x of [232, 300, 402]) for (let k = 0; k < 22; k++) { const w = 4 + k * 0.6; rect(ctx, x - w / 2, 18 + k, w, 1, k < 2 ? '#ff8a3a' : k % 5 ? '#2a2140' : '#463a66'); rect(ctx, x - w / 2, 18 + k, 1, 1, '#6a5a90'); }
  });
}
export function coral(kind: number): Canvas {
  const [a, b, c] = [['#ff7d72', '#d84a62', '#7a2648'], ['#ffc05a', '#e8863a', '#8a3c2a'], ['#c58cff', '#8a5ad8', '#3e2a78']][kind % 3];
  return makeCanvas(30, 26, (ctx) => {
    const r = rng(40 + kind);
    const grow = (x: number, y: number, dx: number, n: number, w: number) => {
      for (let i = 0; i < n; i++) { rect(ctx, x - w / 2 - 1, y, w + 2, 1, c); rect(ctx, x - w / 2, y, w, 1, i % 4 ? b : a); rect(ctx, x - w / 2, y, 1, 1, a); y--; x += dx + (r() - 0.5) * 0.6; }
      if (n > 5) { grow(x, y + 1, dx - 0.5, n * 0.6, Math.max(1, w - 1)); grow(x, y + 1, dx + 0.5, n * 0.6, Math.max(1, w - 1)); }
    };
    grow(15, 25, 0, 9, 4);
  });
}
export function kelp(h = 90, seed = 1): Canvas {
  return makeCanvas(18, h, (ctx) => {
    for (let y = 0; y < h; y++) {
      const x = 9 + Math.sin(y * 0.09 + seed) * 3;
      rect(ctx, x - 1, y, 3, 1, '#17443a'); rect(ctx, x, y, 1, 1, '#4fae5e');
      if (y % 9 < 5) { const s = (Math.floor(y / 9) + seed) % 2 ? 1 : -1; rect(ctx, x + (s > 0 ? 2 : -6 + (y % 9)), y, 6 - (y % 9), 1, y % 9 < 2 ? '#8fd46a' : '#2f7a4e'); }
    }
  });
}

// ---------- beach grill ----------
export function nightSky(): Canvas {
  return makeCanvas(W, H, (ctx) => {
    const hz = 112;
    ditherGradient(ctx, 0, 0, W, hz, NIGHT, 16);
    const r = rng(21);
    for (let i = 0; i < 150; i++) rect(ctx, r() * W, r() * 90, 1, 1, r() < 0.2 ? '#ffe9a8' : '#cdd8ff');
    disc(ctx, 458, 62, 14, '#f4ead0'); disc(ctx, 452, 58, 3, '#d8cca8'); disc(ctx, 464, 68, 2, '#d8cca8');
    hill(ctx, hz, (x) => hallasan(x, 210, 240, 36), '#3a3270', '#262052');
    hill(ctx, hz, (x) => seongsan(x, 540, 66, 26), '#2c2658', '#1b1740');
    ditherGradient(ctx, 0, hz, W, 60, [0x2c3a78, 0x1a2658, 0x10183c], 9);
    ditherGradient(ctx, 0, hz + 60, W, H - hz - 60, [0x6a5870, 0x3c3048], 6);
  });
}

/** Everything around the grill: bamboo posts, thatch eave, counter wall, floor. */
export function grillStand(): Canvas {
  return makeCanvas(W, H, (ctx) => {
    const bamboo = (x: number, y: number, h: number, w: number) => {
      rect(ctx, x - 1, y, w + 2, h, '#1c1218'); rect(ctx, x, y, w, h, '#b48a42'); rect(ctx, x + 1, y, 2, h, '#e6c06a'); rect(ctx, x + w - 2, y, 2, h, '#7a5428');
      for (let k = y + 14; k < y + h; k += 26) { rect(ctx, x - 1, k, w + 2, 2, '#5a3a20'); rect(ctx, x, k + 2, w, 1, '#f0d080'); }
    };
    bamboo(112, 20, 150, 9); bamboo(519, 20, 150, 9);
    thatch(ctx, 90, 0, 460, 26, 60, 11);
    // Counter wall and top
    const wall = planks(DARKWOOD, 64, 64, 11, 6);
    for (let x = 0; x < W; x += 64) for (let y = 168; y < H; y += 55) ctx.drawImage(wall, x, y);
    rect(ctx, 0, 158, W, 11, '#1c1218');
    for (let x = 0; x < W; x += 40) { rect(ctx, x, 159, 39, 4, (x / 40) % 2 ? '#b9804c' : '#a87042'); rect(ctx, x, 159, 39, 1, '#f0bd7c'); rect(ctx, x, 163, 39, 4, '#64402e'); }
    rect(ctx, 0, 168, W, 10, 'rgba(12,6,14,.45)');
  });
}

export function grillBody(): Canvas {
  return makeCanvas(236, 84, (ctx) => {
    rect(ctx, 4, 6, 228, 58, '#120e14');
    rect(ctx, 6, 8, 224, 54, '#2e2a34'); rect(ctx, 6, 8, 224, 2, '#6a6474'); rect(ctx, 6, 50, 224, 12, '#221e28');
    rect(ctx, 12, 11, 212, 17, '#1a0c0c');
    for (let i = 0; i < 5; i++) { rect(ctx, 30 + i * 40, 38, 18, 5, '#120e14'); rect(ctx, 31 + i * 40, 39, 16, 3, '#a8401c'); }
    for (const x of [20, 204]) { rect(ctx, x, 64, 12, 20, '#120e14'); rect(ctx, x + 2, 64, 4, 20, '#4a4452'); }
  });
}
/** A bed of coals; phase shifts which ones glow. */
export function coals(w: number, h: number, phase: number): Canvas {
  const r = rng(77);
  const ramp = ['#3a1414', '#7a2414', '#c8441a', '#ff7a2a', '#ffb84a', '#ffe6a0'];
  return makeCanvas(w, h, (ctx) => {
    for (let i = 0; i < w * h * 0.09; i++) {
      const x = Math.floor(r() * w), y = Math.floor(r() * h), s = 3 + Math.floor(r() * 4), p = r() * 6.28;
      const heat = 0.5 + 0.5 * Math.sin(p + phase * 2.1);
      const k = Math.floor(heat * 4);
      rect(ctx, x, y, s, s - 1, '#180a0c'); rect(ctx, x, y, s - 1, s - 2, ramp[k]); rect(ctx, x, y, 2, 1, ramp[k + 1]);
    }
  });
}
export const grate = (w: number): Canvas => makeCanvas(w, 6, (ctx) => {
  rect(ctx, 0, 0, w, 5, '#17131a'); rect(ctx, 0, 1, w, 2, '#8a8492'); for (let x = 2; x < w; x += 6) { rect(ctx, x, 0, 3, 4, '#c8c2d0'); rect(ctx, x + 1, 3, 2, 2, '#5a5462'); }
});

export const sandTex = (): Canvas => speckle(['#c99a6a', '#d8ac78', '#b98a5e', '#e6c090', '#a87a56'], 64, 4, 0.35);
export const grassTex = (): Canvas => speckle(['#4d7a40', '#5e8e48', '#3f6a3a', '#82b054', '#365c38'], 64, 6, 0.6);
export const basaltTex = (): Canvas => speckle(['#4e4858', '#3c3646', '#625a6c', '#2c2834', '#756c80'], 32, 9, 0.5);

export function vignetteReeds(): Canvas {
  return makeCanvas(W, 80, (ctx) => {
    const r = rng(3);
    for (let i = 0; i < 90; i++) {
      const left = r() < 0.5; const x = left ? r() * 170 : W - r() * 170; const hh = 20 + r() * 52; const lean = (r() - 0.5) * 16;
      for (let k = 0; k < hh; k++) rect(ctx, x + lean * (k / hh) ** 2, 80 - k, 3 - (k / hh) * 2, 1, bayer(i, k) > 0.5 ? '#1c1a34' : '#262246');
    }
  });
}
