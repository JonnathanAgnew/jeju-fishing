// Turns the frozen game into pixels: catches the Phaser canvas as it is drawn, puts it over the 3D set, cuts out the frame,
// gives it its look, and prints it on a white Polaroid card.
import Phaser from 'phaser';
import { CAPTION_MAX, PICTURE, PRINT, type Look } from '../../config/photoData';
import { frameSize, type Frame } from '../../systems/PhotoFrame';
import { stageStill } from '../../render3d/backdrop';

export const PEN = '"Gaegu", "Fredoka", "Plus Jakarta Sans", system-ui, sans-serif';
/** What shows through wherever nothing is drawn, as on the page. */
const BACKING = '#17141c';

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** The two layers of a frozen moment. The 3D one can be redrawn from the side; the sprites are flat and stay. */
export class Still {
  private set: HTMLCanvasElement | null = null;
  constructor(private readonly sprites: HTMLCanvasElement) { this.swing(0); }

  get in3d(): boolean { return this.set !== null; }

  /** Look at the 3D set from `degrees` to the side. */
  swing(degrees: number): void {
    const from = stageStill(degrees);
    if (!from) return;
    const to = this.set ??= makeCanvas(from.width, from.height);
    if (to.width !== from.width || to.height !== from.height) { to.width = from.width; to.height = from.height; }
    // The 3D canvas is wiped once the browser has shown it, so it is copied in the same breath.
    to.getContext('2d')!.drawImage(from, 0, 0);
  }

  /** Draw the frame over the whole of `to`. */
  draw(to: HTMLCanvasElement, f: Frame, look: Look): void {
    const c = to.getContext('2d', { willReadFrequently: true })!, { w, h } = frameSize(f.zoom);
    c.imageSmoothingEnabled = false;
    c.fillStyle = BACKING; c.fillRect(0, 0, to.width, to.height);
    if (this.set) {
      const kx = this.set.width / PICTURE.w, ky = this.set.height / PICTURE.h;
      c.imageSmoothingEnabled = true;
      c.drawImage(this.set, f.x * kx, f.y * ky, w * kx, h * ky, 0, 0, to.width, to.height);
      c.imageSmoothingEnabled = false;
    }
    c.drawImage(this.sprites, f.x, f.y, w, h, 0, 0, to.width, to.height);
    if (look.id === 'plain') return;
    const img = c.getImageData(0, 0, to.width, to.height);
    applyLook(img.data, to.width, to.height, look);
    c.putImageData(img, 0, 0);
  }
}

/** The next drawn frame. WebGL forgets its picture as soon as it is shown, so it is read while the frame is still being drawn. */
export function catchFrame(game: Phaser.Game): Promise<Still> {
  return new Promise((done) => {
    game.events.once(Phaser.Core.Events.POST_RENDER, () => {
      const c = makeCanvas(PICTURE.w, PICTURE.h);
      c.getContext('2d')!.drawImage(game.canvas, 0, 0, PICTURE.w, PICTURE.h);
      done(new Still(c));
    });
  });
}

/** Color a picture in place. RGBA bytes, top row first. */
export function applyLook(data: Uint8ClampedArray, w: number, h: number, look: Look): void {
  const { sat, contrast, gain, lift, corners } = look;
  for (let y = 0, i = 0; y < h; y++) {
    const v = (y / h - 0.5) * 2;
    for (let x = 0; x < w; x++, i += 4) {
      const u = (x / w - 0.5) * 2, r = data[i], g = data[i + 1], b = data[i + 2];
      const gray = 0.3 * r + 0.59 * g + 0.11 * b, edge = 1 - corners * Math.max(0, (u * u + v * v) * 0.75 - 0.25);
      const tone = (c: number, k: 0 | 1 | 2) => (((gray + (c - gray) * sat - 128) * contrast + 128) * gain[k] + lift[k]) * edge;
      data[i] = tone(r, 0); data[i + 1] = tone(g, 1); data[i + 2] = tone(b, 2);
    }
  }
}

/** The finished card: the picture in its white border with the words written underneath. */
export function printCard(picture: CanvasImageSource, caption: string): HTMLCanvasElement {
  const card = makeCanvas(PRINT.w, PRINT.h), c = card.getContext('2d')!, { edge } = PRINT;
  c.fillStyle = '#f8f5ee'; c.fillRect(0, 0, PRINT.w, PRINT.h);
  // Paper grain on a 4 px grid, coarse enough to sit with the pixel art.
  for (let y = 0; y < PRINT.h; y += 4) for (let x = 0; x < PRINT.w; x += 4) {
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, k = n - Math.floor(n);
    if (k > 0.86) { c.fillStyle = k > 0.94 ? '#fffdf8' : '#f0ece2'; c.fillRect(x, y, 4, 4); }
  }
  c.fillStyle = '#dcd5c6'; c.fillRect(0, PRINT.h - 4, PRINT.w, 4); c.fillRect(PRINT.w - 4, 0, 4, PRINT.h);
  c.fillStyle = '#fffefa'; c.fillRect(0, 0, PRINT.w, 4); c.fillRect(0, 0, 4, PRINT.h);
  c.fillStyle = '#cbc3b4'; c.fillRect(edge - 4, edge - 4, PICTURE.w + 8, PICTURE.h + 8);
  c.drawImage(picture, edge, edge, PICTURE.w, PICTURE.h);

  const room = PICTURE.w - edge, y = edge + PICTURE.h + (PRINT.h - edge - PICTURE.h) / 2;
  c.fillStyle = '#2f3350'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let size = 60; size >= 24; size -= 2) {
    c.font = `700 ${size}px ${PEN}`;
    if (c.measureText(caption).width <= room) break;
  }
  c.fillText([...caption].slice(0, CAPTION_MAX).join(''), PRINT.w / 2, y, room);
  return card;
}

const FONT_WAIT_MS = 1500;
/** Draw the card in its handwriting, waiting a moment for the font but never without end. */
export async function printPhoto(picture: Blob | HTMLCanvasElement, caption: string): Promise<HTMLCanvasElement> {
  await Promise.race([document.fonts.load(`700 60px Gaegu`, caption).catch(() => undefined), new Promise((ok) => setTimeout(ok, FONT_WAIT_MS))]);
  return printCard(picture instanceof Blob ? await createImageBitmap(picture) : picture, caption);
}

/** Encoded at once: toBlob() waits for the browser to be idle, which takes seconds on a busy computer, and the album would give up first. */
export async function toPng(c: HTMLCanvasElement): Promise<Blob> {
  const data = atob(c.toDataURL('image/png').split(',')[1]);
  return new Blob([Uint8Array.from(data, (ch) => ch.charCodeAt(0))], { type: 'image/png' });
}

/** Hand the finished card to the browser as a download. */
export async function savePng(picture: Blob | HTMLCanvasElement, caption: string, name: string): Promise<void> {
  const url = URL.createObjectURL(await toPng(await printPhoto(picture, caption)));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
