// The cabin flag on its pole, waving, as plain pixels: BoatView, the 3D sets and the paint studio all fly this one.
// It is drawn at two pixels a boat pixel, so a picture painted at 24x16 keeps every pixel and stays small on a raft.
import { FLAG_CLOTH, FLAG_PIC } from '../../config/boatCosmeticsData';
import { pictureKey, unpackPixels, type PaintPixels } from '../../systems/BoatPaint';
import { INK } from './pixelGrid';

export const FLAG_DENSITY = 2;
export const FLAG_FRAMES = 8;
export const FLAG_FPS = 7;
/** The frame for a flag that doesn't move. */
export const FLAG_STILL = 3;
/** One frame, and the middle of the pole in it. The foot of the pole is the bottom edge. */
export const FLAG_SHEET = { w: 30, h: 42, pole: 28 };
const LEFT = 3, TOP = 4;

/** Names this flag, or null when there is none to fly. */
export const flagKey = (flag: string | null): string | null => (flag ? `boat-flag-${pictureKey(flag)}` : null);

/** RGBA. The wind blows toward the stern, so the hoist is on the right and waves run out to the left. */
export function flagPixels(art: PaintPixels, frame: number): Uint8ClampedArray {
  const { w: W, h: H, pole } = FLAG_SHEET, out = new Uint8ClampedArray(W * H * 4);
  const put = (x: number, y: number, c: number, light = 0) => {
    // Folds lean cream in the light and plum in the shade.
    const to = light > 0 ? 0xfffaf0 : 0x4a3a78, k = Math.abs(light), ch = (s: number) => { const v = (c >> s) & 255; return Math.round(v + (((to >> s) & 255) - v) * k); };
    out.set([ch(16), ch(8), ch(0), 255], (y * W + x) * 4);
  };
  for (let y = 2; y < H; y++) { put(pole - 1, y, 0xe0c090); put(pole, y, 0x8a5a34); }
  for (const y of [0, 1]) { put(pole - 1, y, 0xffe08a); put(pole, y, 0xd4a83a); }
  const cloth: [number, number][] = [];
  for (let x = 0; x < FLAG_PIC.w; x++) {
    const away = FLAG_PIC.w - 1 - x, turn = (frame / FLAG_FRAMES) * Math.PI * 2 - away * 0.36;
    const drop = Math.round(Math.sin(turn) * 2 * Math.min(1, away / 12)), fold = Math.cos(turn) * Math.min(1, away / 6);
    for (let y = 0; y < FLAG_PIC.h; y++) {
      const c = art[y * FLAG_PIC.w + x], at: [number, number] = [LEFT + x, TOP + y + drop];
      put(...at, c < 0 ? FLAG_CLOTH : c, fold > 0.55 ? 0.2 : fold < -0.55 ? -0.22 : 0);
      cloth.push(at);
    }
  }
  for (const [x, y] of cloth) for (const [nx, ny] of [[x - 1, y], [x, y - 1], [x, y + 1]]) if (!out[(ny * W + nx) * 4 + 3]) put(nx, ny, INK);
  return out;
}

/** One canvas for each frame. */
export function flagCanvases(art: PaintPixels): HTMLCanvasElement[] {
  return Array.from({ length: FLAG_FRAMES }, (_, i) => {
    const c = document.createElement('canvas');
    c.width = FLAG_SHEET.w; c.height = FLAG_SHEET.h;
    drawFlag(c, art, i);
    return c;
  });
}
export function drawFlag(c: HTMLCanvasElement, art: PaintPixels, frame: number): void {
  const ctx = c.getContext('2d')!, img = ctx.createImageData(FLAG_SHEET.w, FLAG_SHEET.h);
  img.data.set(flagPixels(art, frame)); ctx.putImageData(img, 0, 0);
}
/** The picture in a save, or null when there is no flag. */
export const flagOf = (flag: string | null): PaintPixels | null => unpackPixels(flag, FLAG_PIC);
