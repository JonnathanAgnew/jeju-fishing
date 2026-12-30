// Procedural pixel-art helpers, and the fish textures.
import Phaser from 'phaser';
import type { Doneness } from '../config/cookingData';
import { fishTexture, type FishArt } from '../config/fishData';
import { paintCooked, paintFish, SWIM_FRAMES } from './fish/paintFish';
import type { Raster } from './fish/raster';
import { addHiResTexture } from './hires';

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

export const canvasOf = (r: Raster, w = r.w, h = r.h): HTMLCanvasElement => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d')!.putImageData(new ImageData(r.data, r.w, r.h), 0, 0);
  return c;
};

/** A species' side view (head at the right), painted from src/ui/fish/fishSpecs.ts at two pixels per world unit. */
export function makeFish(scene: Phaser.Scene, key: string, s: FishArt): void {
  const r = paintFish(s.sprite);
  if ((scene.textures as Partial<Phaser.Textures.TextureManager>).addCanvas) { addHiResTexture(scene, key, canvasOf(r)); return; }
  // demo.html hands in a bare canvas factory and wants world-size pixels.
  const w = r.w >> 1, h = r.h >> 1, tex = scene.textures.createCanvas(key, w, h)!;
  tex.getContext().drawImage(canvasOf(r), 0, 0, w, h);
  tex.refresh();
}

const lazy = (scene: Phaser.Scene, key: string, paint: () => Raster): string => {
  if (!scene.textures.exists(key)) addHiResTexture(scene, key, canvasOf(paint()));
  return key;
};
/** Texture of one swimming frame, made on first use. Frame 0 is the plain species texture. */
export const fishFrame = (scene: Phaser.Scene, id: string, frame: number): string =>
  frame % SWIM_FRAMES === 0 ? fishTexture(id) : lazy(scene, `${fishTexture(id)}~${frame % SWIM_FRAMES}`, () => paintFish(id, frame));
/** Texture of a fish on the grill at a doneness, painted `size` times as big, made on first use. */
export const cookedFish = (scene: Phaser.Scene, id: string, done: Doneness, size = 1): string =>
  lazy(scene, `${fishTexture(id)}@${done.toLowerCase().replace(' ', '-')}${size === 1 ? '' : `*${size.toFixed(2)}`}`, () => paintCooked(id, done, size));
