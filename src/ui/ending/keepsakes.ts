// The two things in the box. Repaint one here and it changes everywhere: the box, the cabin window, the door of the house.
import { INSCRIPTION_LINES, PHOTO } from '../../config/endingData';
import { h } from '../dom/UiOverlay';
import { paintEmptyCove } from './coveArt';
import { canvasOf, type Ctx, D, stroke } from '../paint/pixels';

/** The family name the lettering is bundled under (see ending.css). */
export const HAND = 'Nothing You Could Do';

let photo: HTMLCanvasElement | null = null;
/** What the photo shows: the cove, with nobody in it. */
export function photoPicture(): HTMLCanvasElement {
  return (photo ??= canvasOf(PHOTO.w, PHOTO.h, (ctx) => { ctx.drawImage(paintEmptyCove(), -PHOTO.x * D, -PHOTO.y * D); }));
}

/** The front of the photo, in its white border. Sized by its own font-size: 1em = 1/40 of its width. */
export function polaroid(): { el: HTMLElement; picture: HTMLElement } {
  const c = document.createElement('canvas'), src = photoPicture();
  c.width = src.width; c.height = src.height;
  c.getContext('2d')!.drawImage(src, 0, 0);
  const picture = h('div', { class: 'keep-photo' }, c);
  return { el: h('div', { class: 'keep-polaroid' }, picture), picture };
}
/** Its back, with the handwriting. */
export function polaroidBack(): HTMLElement {
  const [line, date] = INSCRIPTION_LINES;
  // One text node per line with a real space between, so the words read, copy and are spoken exactly as written.
  return h('div', { class: 'keep-polaroid keep-back', 'aria-hidden': 'true' }, h('p', { class: 'keep-writing' }, h('span', {}, line), ' ', h('span', {}, date)));
}

/** The pendant: a little rose heart on a silver ring. (x, y) is where it hangs from, in canvas pixels; `s` pixels per step. */
export function paintPendant(ctx: Ctx, x: number, y: number, s = 1): void {
  const rows = ['.....l.....', '....l.g....', '....l.g....', '..kk.l.kk..', '.kppklkrrk.', 'kpwwpkrrrmk', 'kpwprrrrrmk', 'kprrrrrrrmk', '.krrrrrrmk.', '..krrrrmk..', '...krrmk...', '....kmk....'];
  const tone: Record<string, string> = { l: '#eef2fa', g: '#8a93a8', k: '#7d2746', m: '#c9486f', r: '#ef6f93', p: '#ffa3ba', w: '#fff4f6' };
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (tone[ch]) { ctx.fillStyle = tone[ch]; ctx.fillRect(Math.round(x + (i - 5) * s), Math.round(y + j * s), s, s); } }));
}

/** A thin chain through three points, drawn link by link. */
export function paintChain(ctx: Ctx, a: [number, number], b: [number, number], c: [number, number], s = 1): void {
  stroke(ctx, [a, b, c], s, s, '#aab2c4');
  const n = Math.ceil((Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / (3 * s));
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    ctx.fillStyle = i % 2 ? '#5f677c' : '#eef2fa';
    ctx.fillRect(Math.round(u * u * a[0] + 2 * u * t * b[0] + t * t * c[0] - s / 2), Math.round(u * u * a[1] + 2 * u * t * b[1] + t * t * c[1] - s / 2), s, s);
  }
}

/** The necklace, laid down (on the cloth) or held up by its chain. */
export function paintNecklace(held: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 96;
  const ctx = c.getContext('2d')!;
  if (held) {
    paintChain(ctx, [30, 0], [34, 50], [47, 70]); paintChain(ctx, [66, 0], [62, 50], [49, 70]);
    paintPendant(ctx, 48, 69, 2);
    return c;
  }
  // Tossed down in a loose loop with the pendant at the front.
  ctx.globalAlpha = 0.35; stroke(ctx, [[46, 62], [2, 50], [20, 22]], 2, 2, '#1c141c'); stroke(ctx, [[52, 62], [98, 40], [66, 18]], 2, 2, '#1c141c'); ctx.fillStyle = '#1c141c'; ctx.beginPath(); ctx.ellipse(51, 76, 11, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  paintChain(ctx, [46, 60], [2, 48], [20, 20]); paintChain(ctx, [20, 20], [34, 6], [48, 13]); paintChain(ctx, [50, 60], [96, 38], [64, 16]); paintChain(ctx, [64, 16], [56, 11], [47, 13]);
  paintPendant(ctx, 48, 60, 2);
  return c;
}
