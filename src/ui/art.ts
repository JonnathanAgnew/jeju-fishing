// Procedural pixel-art helpers used by BootScene to make placeholder textures.
import Phaser from 'phaser';
import type { FishArt } from '../config/fishData';

export type RGB = [number, number, number];
export const rgb = (hex: number): RGB => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
export const lerpRGB = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t),
];
export const css = (c: RGB, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x: number, y: number) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

/**
 * Vertical gradient quantized into `levels` bands with Bayer dithering between bands,
 * which gives the banded 16-bit look rather than a smooth modern gradient.
 */
export function ditherGradient(ctx: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number,
  stops: number[], levels: number): void {
  const cols = stops.map(rgb);
  const palette: RGB[] = [];
  for (let i = 0; i < levels; i++) {
    const t = (i / (levels - 1)) * (cols.length - 1);
    const k = Math.min(cols.length - 2, Math.floor(t));
    palette.push(lerpRGB(cols[k], cols[k + 1], t - k));
  }
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const f = (y / Math.max(1, h - 1)) * (levels - 1);
    const lo = Math.floor(f);
    const frac = f - lo;
    for (let x = 0; x < w; x++) {
      const c = frac > bayer(x, y) && lo + 1 < levels ? palette[lo + 1] : palette[lo];
      const i = (y * w + x) * 4;
      img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, x0, y0);
}

/** Fill a silhouette by column heights so edges stay pixel-crisp (no canvas antialiasing). */
export function silhouette(ctx: CanvasRenderingContext2D, x0: number, x1: number, baseY: number,
  heightAt: (x: number) => number, color: string): void {
  ctx.fillStyle = color;
  for (let x = x0; x < x1; x++) {
    const h = Math.round(heightAt(x));
    if (h > 0) ctx.fillRect(x, baseY - h, 1, h);
  }
}

/** Build a texture from ASCII rows. '.' or ' ' = transparent. */
export function fromRows(scene: Phaser.Scene, key: string, rows: string[], pal: Record<string, number>): void {
  const w = Math.max(...rows.map((r) => r.length));
  const tex = scene.textures.createCanvas(key, w, rows.length)!;
  const ctx = tex.getContext();
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === '.' || ch === ' ' || pal[ch] === undefined) return;
      ctx.fillStyle = css(rgb(pal[ch]));
      ctx.fillRect(x, y, 1, 1);
    });
  });
  tex.refresh();
}

export type FishShape = FishArt;

const lighten = (hex: number, t: number): number => {
  const c = lerpRGB(rgb(hex), [255, 255, 255], t);
  return (c[0] << 16) | (c[1] << 8) | c[2];
};
const darken = (hex: number, t: number): number => {
  const c = lerpRGB(rgb(hex), [16, 12, 28], t);
  return (c[0] << 16) | (c[1] << 8) | c[2];
};

/**
 * Procedural side-view fish (head at the right) with a dark navy outline, 3-tone body shading
 * (highlight / body / shadow), belly, eye, fins and tail. Extra parts cover the v0.3 species:
 * spots and bars, a swordfish bill, a hammerhead's head, a shark tail and flying-fish wings.
 */
export function makeFish(scene: Phaser.Scene, key: string, s: FishShape): void {
  const tailLen = s.tail === 'ribbon' ? 0 : Math.max(4, Math.round(s.height * (s.tail === 'shark' ? 1.0 : 0.8)));
  const billLen = s.head === 'bill' ? Math.round(s.length * 0.4) : 0;
  const finRoom = s.dorsal === 'tall' || s.dorsal === 'shark' ? 4 : 2;
  const hammer = s.head === 'hammer' ? 3 : 0;
  const W = s.length + tailLen + billLen + 2;
  const H = s.height + 4 + finRoom + hammer * 2;
  const grid: (number | null)[][] = Array.from({ length: H }, () => Array(W).fill(null));
  const cy = Math.floor((H + finRoom - 2) / 2);
  const bodyStart = tailLen + 1;
  const hi = lighten(s.body, 0.35);
  const lo = darken(s.body, 0.25);
  const set = (x: number, y: number, c: number) => { if (x >= 0 && y >= 0 && x < W && y < H) grid[y][x] = c; };
  const hump = s.hump ?? 0;
  const halves: number[] = [];
  // Body: ribbon fish taper to a point; others are a lens, optionally humped (deeper back).
  for (let i = 0; i < s.length; i++) {
    const t = i / (s.length - 1); // 0 = tail end, 1 = nose
    let half: number;
    if (s.tail === 'ribbon') half = (s.height / 2) * Math.min(1, t * 2.2) * (t > 0.92 ? (1 - t) / 0.08 * 0.6 + 0.4 : 1);
    else half = (s.height / 2) * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.55) / 0.55, 2)));
    half = Math.max(0.6, half);
    halves.push(half);
    const top = Math.round(cy - half * (1 + hump * 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.15))));
    const bot = Math.round(cy + half);
    const x = bodyStart + i;
    for (let y = top; y <= bot; y++) {
      const belly = y > cy + half * 0.25;
      let c = belly ? s.belly : y <= top ? hi : y >= cy && !belly ? lo : s.body;
      if (!belly) {
        if (s.stripes === 'wavy' && y < cy && ((x + Math.round(Math.sin(x * 0.9) * 1.5)) % 3 === 0)) c = s.accent;
        if (s.stripes === 'bars' && x % 4 === 0 && y > top) c = s.accent;
        if (s.stripes === 'spots' && (x * 7 + y * 13) % 9 === 0 && y > top) c = s.accent;
      }
      if (s.stripes === 'band' && y === Math.round(cy - half * 0.1)) c = s.accent;
      set(x, y, c);
    }
  }
  // Tail
  const tx = bodyStart;
  if (s.tail === 'fork') {
    for (let k = 0; k < tailLen; k++) {
      const spread = Math.round((k / tailLen) * (s.height * 0.75));
      set(tx - 1 - k, cy - spread, s.body); set(tx - 1 - k, cy - spread + 1, s.body);
      set(tx - 1 - k, cy + spread, lo); set(tx - 1 - k, cy + spread - 1, s.body);
    }
  } else if (s.tail === 'fan') {
    for (let k = 0; k < tailLen; k++) {
      const spread = Math.round(1 + (k / tailLen) * (s.height * 0.55));
      for (let y = cy - spread; y <= cy + spread; y++) set(tx - 1 - k, y, k === tailLen - 1 ? lo : s.body);
    }
  } else if (s.tail === 'shark') {
    // Heterocercal: long upper lobe sweeping up and back, short lower lobe.
    for (let k = 0; k < tailLen; k++) {
      const up = Math.round((k / tailLen) * (s.height * 0.95));
      set(tx - 1 - k, cy - up, s.body); set(tx - 1 - k, cy - up + 1, s.body);
      if (k < tailLen / 2) set(tx - 1 - k, cy + Math.round(k * 0.8), lo);
    }
  }
  // Dorsal fin
  const mid = bodyStart + Math.floor(s.length * 0.45);
  const topAt = (x: number) => { for (let y = 0; y < H; y++) if (grid[y][x] !== null) return y; return cy; };
  const botAt = (x: number) => { for (let y = H - 1; y >= 0; y--) if (grid[y][x] !== null) return y; return cy; };
  if (s.dorsal === 'spiny') {
    for (let k = -3; k <= 3; k++) if (k % 2 === 0) { const t = topAt(mid + k); set(mid + k, t - 1, s.accent); set(mid + k, t - 2, s.accent); }
  } else if (s.dorsal === 'low') {
    for (let k = -2; k <= 2; k++) set(mid + k, topAt(mid + k) - 1, s.body);
  } else if (s.dorsal === 'finlets') {
    const t0 = topAt(mid); set(mid, t0 - 1, s.body); set(mid + 1, t0 - 1, s.body); set(mid + 1, t0 - 2, s.body);
    for (let k = 2; k < 8; k += 2) { set(bodyStart + k, topAt(bodyStart + k) - 1, s.accent); set(bodyStart + k, botAt(bodyStart + k) + 1, s.accent); }
  } else if (s.dorsal === 'tall' || s.dorsal === 'shark') {
    // Tall sail (swordfish) or a triangular shark fin, peaked toward the tail (raked back).
    const baseW = s.dorsal === 'tall' ? 7 : 6;
    const hgt = s.dorsal === 'tall' ? 5 : 4;
    const x0 = mid - Math.floor(baseW / 2) + (s.dorsal === 'tall' ? 2 : 0);
    const tops = Array.from({ length: baseW }, (_, c) => topAt(x0 + c));
    for (let c = 0; c < baseW; c++) {
      const t = c / (baseW - 1); // 0 = tail side, 1 = head side
      const hc = Math.max(1, Math.round(t < 0.35 ? hgt * (0.4 + 0.6 * (t / 0.35)) : hgt * (1 - (t - 0.35) / 0.65)));
      for (let r = 1; r <= hc; r++) set(x0 + c, tops[c] - r, r === hc ? hi : s.body);
    }
  }
  // Pectoral fin, or flying-fish wings swept back along the body.
  const pec = bodyStart + Math.floor(s.length * 0.62);
  if (s.wings) {
    for (let k = 0; k < Math.round(s.length * 0.55); k++) {
      const y = cy - 1 - Math.round(k * 0.35);
      set(pec - k, y, s.accent); set(pec - k, y - 1, lighten(s.accent, 0.3));
    }
  } else if (s.height >= 6 && s.tail !== 'ribbon') {
    set(pec, cy + 1, lo); set(pec - 1, cy + 2, lo);
  }
  // Head extras.
  const nose = bodyStart + s.length - 1;
  if (s.head === 'bill') {
    for (let k = 1; k <= billLen; k++) set(nose + k, cy - 1 + (k > billLen * 0.6 ? 0 : 0), k === billLen ? hi : darken(s.body, 0.1));
  } else if (s.head === 'hammer') {
    // A wide flat head: a vertical bar at the front with an eye at each tip.
    const hx = nose - 2;
    const reach = Math.round(s.height / 2) + hammer;
    for (let y = cy - reach; y <= cy + reach - 1; y++) { set(hx, y, s.body); set(hx + 1, y, y < cy ? hi : lo); }
    set(hx + 1, cy - reach, 0x101018); set(hx + 1, cy + reach - 1, 0x101018);
  }
  // Eye + gill
  const ex = nose - Math.max(2, Math.round(s.length * 0.14)) + 1;
  if (s.head !== 'hammer') { set(ex, cy - 1, 0xffffff); set(ex + 1, cy - 1, 0x101018); }
  if (s.height >= 6) for (let y = cy - 1; y <= cy + 1; y++) set(ex - 2, y, s.belly === s.body ? s.accent : lo);
  if (s.tail === 'shark') for (let k = 0; k < 3; k++) set(ex - 3 - k, cy, lo); // gill slits
  // Outline
  const out = grid.map((r) => r.slice());
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grid[y][x] !== null) continue;
    const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[y + dy]?.[x + dx] != null);
    if (n) out[y][x] = 0x141020;
  }
  // Trim empty rows so sprites sit centered on their swim line.
  let y0 = 0, y1 = H - 1;
  while (y0 < y1 && out[y0].every((c) => c === null)) y0++;
  while (y1 > y0 && out[y1].every((c) => c === null)) y1--;
  const tex = scene.textures.createCanvas(key, W, y1 - y0 + 1)!;
  const ctx = tex.getContext();
  for (let y = y0; y <= y1; y++) out[y].forEach((c, x) => { if (c !== null) { ctx.fillStyle = css(rgb(c)); ctx.fillRect(x, y - y0, 1, 1); } });
  tex.refresh();
}
