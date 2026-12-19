// A tiny raster for boat art. Coordinates are boat-local (0,0 = hull center at the waterline);
// the grid maps them onto a w x h canvas. Shapes are filled first, then outline() wraps the whole
// silhouette in a 1px dark line, so every part gets a consistent outline.

export const INK = 0x141020; // outline: dark navy-charcoal

export class PixelGrid {
  private cells: Int32Array;

  constructor(readonly w: number, readonly h: number, readonly ox: number, readonly oy: number) {
    this.cells = new Int32Array(w * h).fill(-1);
  }

  private idx(x: number, y: number): number {
    const cx = Math.round(x) + this.ox, cy = Math.round(y) + this.oy;
    return cx < 0 || cy < 0 || cx >= this.w || cy >= this.h ? -1 : cy * this.w + cx;
  }

  set(x: number, y: number, c: number): void { const i = this.idx(x, y); if (i >= 0) this.cells[i] = c; }
  get(x: number, y: number): number { const i = this.idx(x, y); return i >= 0 ? this.cells[i] : -1; }
  filled(x: number, y: number): boolean { return this.get(x, y) >= 0; }

  rect(x: number, y: number, w: number, h: number, c: number): void {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }
  hline(x0: number, x1: number, y: number, c: number): void { for (let x = x0; x <= x1; x++) this.set(x, y, c); }
  vline(x: number, y0: number, y1: number, c: number): void { for (let y = y0; y <= y1; y++) this.set(x, y, c); }

  /** Bresenham line. */
  line(x0: number, y0: number, x1: number, y1: number, c: number): void {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** ASCII stamp: each char maps through pal; '.' and unknown chars are skipped. */
  stamp(x: number, y: number, rows: string[], pal: Record<string, number>): void {
    rows.forEach((row, yy) => [...row].forEach((ch, xx) => { const c = pal[ch]; if (c !== undefined) this.set(x + xx, y + yy, c); }));
  }

  /** Wrap every filled region in a 1px outline (4-neighbourhood). */
  outline(c: number = INK): void {
    const add: number[] = [];
    for (let cy = 0; cy < this.h; cy++) {
      for (let cx = 0; cx < this.w; cx++) {
        const i = cy * this.w + cx;
        if (this.cells[i] >= 0) continue;
        const n = (cx > 0 && this.cells[i - 1] >= 0) || (cx < this.w - 1 && this.cells[i + 1] >= 0)
          || (cy > 0 && this.cells[i - this.w] >= 0) || (cy < this.h - 1 && this.cells[i + this.w] >= 0);
        if (n) add.push(i);
      }
    }
    for (const i of add) this.cells[i] = c;
  }

  /** Write to a canvas. Rows below the waterline (y >= submergedFrom) are drawn translucent. */
  paint(ctx: CanvasRenderingContext2D, submergedFrom = Infinity, submergedAlpha = 0.55): void {
    const img = ctx.createImageData(this.w, this.h);
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      if (c < 0) continue;
      img.data[i * 4] = (c >> 16) & 255; img.data[i * 4 + 1] = (c >> 8) & 255; img.data[i * 4 + 2] = c & 255; img.data[i * 4 + 3] = Math.floor(i / this.w) - this.oy >= submergedFrom ? Math.round(255 * submergedAlpha) : 255;
    }
    ctx.putImageData(img, 0, 0);
  }
}
