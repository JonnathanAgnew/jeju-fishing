// A small RGBA pixel buffer the Hallabong Press art paints into (1 buffer px = 1 world unit).
import Phaser from 'phaser';
import { rgb, type RGB } from '../art';

export const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export class Px {
  readonly data: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number) { this.data = new Uint8ClampedArray(w * h * 4); }

  /** Source-over blend of one pixel. */
  set(x: number, y: number, c: number | RGB, a = 1): void {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 4, d = this.data;
    const v = typeof c === 'number' ? rgb(c) : c;
    const da = d[i + 3] / 255, oa = a + da * (1 - a);
    for (let k = 0; k < 3; k++) d[i + k] = (v[k] * a + d[i + k] * da * (1 - a)) / oa;
    d[i + 3] = oa * 255;
  }
  rect(x: number, y: number, w: number, h: number, c: number, a = 1): void { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a); }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: number, a = 1): void {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, c, a);
  }
  alpha(x: number, y: number): number { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.data[(y * this.w + x) * 4 + 3]; }
  /** 1px outline around everything painted so far. */
  outline(c: number): void {
    const edge: [number, number][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.alpha(x, y) < 128 && (this.alpha(x - 1, y) > 128 || this.alpha(x + 1, y) > 128 || this.alpha(x, y - 1) > 128 || this.alpha(x, y + 1) > 128)) edge.push([x, y]);
    }
    for (const [x, y] of edge) this.set(x, y, c);
  }
  canvas(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = this.w; cv.height = this.h;
    cv.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(this.data), this.w, this.h), 0, 0);
    return cv;
  }
}

/** Paint a texture once per game and reuse it. */
export function texture(scene: Phaser.Scene, key: string, paint: () => Px): string {
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, paint().canvas());
  return key;
}
