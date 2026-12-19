// Procedural pixel-art helpers used by BootScene to make placeholder textures.
import Phaser from 'phaser';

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

export interface FishShape {
  length: number; height: number; body: number; belly: number; accent: number;
  tail: 'fork' | 'fan' | 'ribbon'; stripes?: 'wavy' | 'band' | 'none'; dorsal?: 'spiny' | 'low' | 'finlets';
}

/** Procedural side-view fish with outline, belly shade, eye, fins and tail. */
export function makeFish(scene: Phaser.Scene, key: string, s: FishShape): void {
  const tailLen = s.tail === 'ribbon' ? 0 : Math.max(4, Math.round(s.height * 0.8));
  const W = s.length + tailLen + 2;
  const H = s.height + 6;
  const grid: (number | null)[][] = Array.from({ length: H }, () => Array(W).fill(null));
  const cy = Math.floor(H / 2);
  const bodyStart = tailLen + 1;
  const set = (x: number, y: number, c: number) => { if (x >= 0 && y >= 0 && x < W && y < H) grid[y][x] = c; };
  // Body: head at right. Ribbon fish taper to a point at the tail.
  for (let i = 0; i < s.length; i++) {
    const t = i / (s.length - 1); // 0 = tail end, 1 = nose
    let half: number;
    if (s.tail === 'ribbon') half = (s.height / 2) * Math.min(1, t * 2.2) * (t > 0.92 ? (1 - t) / 0.08 * 0.6 + 0.4 : 1);
    else half = (s.height / 2) * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.55) / 0.55, 2)));
    half = Math.max(0.6, half);
    const top = Math.round(cy - half);
    const bot = Math.round(cy + half);
    for (let y = top; y <= bot; y++) {
      const x = bodyStart + i;
      const belly = y > cy + half * 0.25;
      let c = belly ? s.belly : s.body;
      if (s.stripes === 'wavy' && !belly && y < cy && ((x + Math.round(Math.sin(x * 0.9) * 1.5)) % 3 === 0)) c = s.accent;
      if (s.stripes === 'band' && y === Math.round(cy - half * 0.2)) c = s.accent;
      set(x, y, c);
    }
  }
  // Tail
  const tx = bodyStart;
  if (s.tail === 'fork') {
    for (let k = 0; k < tailLen; k++) {
      const spread = Math.round((k / tailLen) * (s.height * 0.75));
      set(tx - 1 - k, cy - spread, s.body); set(tx - 1 - k, cy - spread + 1, s.body);
      set(tx - 1 - k, cy + spread, s.body); set(tx - 1 - k, cy + spread - 1, s.body);
    }
  } else if (s.tail === 'fan') {
    for (let k = 0; k < tailLen; k++) {
      const spread = Math.round(1 + (k / tailLen) * (s.height * 0.55));
      for (let y = cy - spread; y <= cy + spread; y++) set(tx - 1 - k, y, s.body);
    }
  }
  // Dorsal fin
  const mid = bodyStart + Math.floor(s.length * 0.45);
  const topAt = (x: number) => { for (let y = 0; y < H; y++) if (grid[y][x] !== null) return y; return cy; };
  if (s.dorsal === 'spiny') {
    for (let k = -3; k <= 3; k++) if (k % 2 === 0) { const t = topAt(mid + k); set(mid + k, t - 1, s.accent); set(mid + k, t - 2, s.accent); }
  } else if (s.dorsal === 'low') {
    for (let k = -2; k <= 2; k++) set(mid + k, topAt(mid + k) - 1, s.body);
  } else if (s.dorsal === 'finlets') {
    const t0 = topAt(mid); set(mid, t0 - 1, s.body); set(mid + 1, t0 - 1, s.body); set(mid + 1, t0 - 2, s.body);
    for (let k = 2; k < 8; k += 2) { set(bodyStart + k, topAt(bodyStart + k) - 1, s.accent); set(bodyStart + k, cy + Math.round(s.height / 2) + 1, s.accent); }
  }
  // Eye + gill
  const ex = bodyStart + s.length - Math.max(3, Math.round(s.length * 0.14));
  set(ex, cy - 1, 0xffffff); set(ex + 1, cy - 1, 0x101018);
  if (s.height >= 6) for (let y = cy - 1; y <= cy + 1; y++) set(ex - 2, y, s.belly === s.body ? s.accent : s.belly);
  // Outline
  const out = grid.map((r) => r.slice());
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grid[y][x] !== null) continue;
    const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[y + dy]?.[x + dx] != null);
    if (n) out[y][x] = 0x141020;
  }
  const tex = scene.textures.createCanvas(key, W, H)!;
  const ctx = tex.getContext();
  out.forEach((row, y) => row.forEach((c, x) => { if (c !== null) { ctx.fillStyle = css(rgb(c)); ctx.fillRect(x, y, 1, 1); } }));
  tex.refresh();
}
