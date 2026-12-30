// Looking down into the open box: tin walls, a tray of old hooks folded back with the lid, and faded cloth.
import { canvasOf, clamp01, dither, hash, noise, perPixel, rgb, step } from '../paint/pixels';

/** The stage, in world units; ending.css lays the keepsakes over the cloth. */
export const BOX_W = 300, BOX_H = 200;

export function paintOpenBox(): HTMLCanvasElement {
  return canvasOf(BOX_W, BOX_H, (ctx, w, h) => {
    const fill = (c: string, x: number, y: number, fw: number, fh: number) => { ctx.fillStyle = c; ctx.fillRect(x, y, fw, fh); };
    const tin = ['#27302c', '#36423b', '#46554b', '#58695b', '#70816e', '#8e9d86'].map(rgb), rust = ['#3e2620', '#5e3828', '#7e4e32', '#a4683e'].map(rgb), cloth = ['#4e4a62', '#625e78', '#7a768e', '#9490a2', '#aeaab4', '#c6c2c4'].map(rgb);
    /** Worn tin: paint rubbed back to rust in patches and along the rims. */
    const metal = (x0: number, y0: number, mw: number, mh: number, light: number, seed: number) => {
      const c = document.createElement('canvas'); c.width = mw; c.height = mh;
      perPixel(c.getContext('2d')!, mw, mh, (x, y) => {
        const edge = Math.min(x, y, mw - 1 - x, mh - 1 - y), wear = noise(x / 22, y / 15, seed) * 0.62 + noise(x / 5, y / 5, seed + 1) * 0.38 + clamp01(1 - edge / 7) * 0.26;
        return wear > 0.7 ? rust[step(4, noise(x / 4, y / 3, seed + 2), x, y)] : tin[step(6, light + (noise(x / 60, y / 4, seed + 3) - 0.5) * 0.26, x, y)];
      });
      ctx.drawImage(c, x0, y0);
    };
    // The lid leans back behind the box, with its folding tray.
    fill('#120e16', 22, 2, w - 44, 96); metal(26, 6, w - 52, 88, 0.42, 11); fill('#1b1a20', 44, 20, w - 88, 62); metal(48, 24, w - 96, 54, 0.2, 21);
    for (let i = 0; i < 6; i++) { const x = 56 + i * 83; fill('#15161c', x, 32, 74, 38); fill('#3a463f', x, 69, 74, 2); }
    const hook = (x: number, y: number, c: string) => { ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI); ctx.moveTo(x + 7, y); ctx.lineTo(x + 7, y - 14); ctx.stroke(); };
    hook(80, 52, '#8a6a50'); hook(104, 54, '#70564a'); hook(332, 53, '#8a6a50');
    for (const [x, c] of [[168, '#b8483c'], [190, '#d8b45c'], [430, '#6e9a94']] as const) { fill('#0e0c12', x + 1, 55, 16, 8); fill(c, x, 48, 16, 12); fill('#f2e6d0', x, 48, 16, 5); }
    fill('#54627a', 244, 46, 46, 14); fill('#7f8ea6', 244, 46, 46, 3); fill('#2c3444', 252, 52, 30, 2);
    // Hinges.
    for (const x of [96, w - 128]) { fill('#1a1418', x, 90, 32, 18); fill('#7e4e32', x + 2, 92, 28, 6); fill('#a4683e', x + 2, 92, 28, 2); fill('#5e3828', x + 2, 100, 28, 6); }
    // The box: rim, inner walls in shade, then the cloth.
    fill('#100c14', 6, 100, w - 12, h - 104); metal(10, 104, w - 20, h - 112, 0.62, 31); fill('#17151c', 26, 116, w - 52, h - 136); metal(30, 120, w - 60, h - 144, 0.12, 41);
    const cx = 38, cy = 126, cw = w - 76, ch = h - 156;
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    perPixel(c.getContext('2d')!, cw, ch, (x, y) => {
      const wavy = 5 + noise(x / 26, 0, 51) * 8, side = 4 + noise(0, y / 22, 52) * 9;
      if (y < wavy || x < side || cw - x < side + 3 || ch - y < 3 + noise(x / 18, 9, 53) * 6) return null;
      // Creases run corner to corner; the print is a small faded check.
      const fold = noise((x + y * 0.8) / 46, (x - y) / 90, 54) * 0.62 + noise((x - y) / 34, (x + y) / 80, 55) * 0.38, check = ((x >> 3) + (y >> 3)) % 4 === 0 ? 0.1 : 0, weave = (x + y) % 2 ? 0.03 : 0;
      const far = clamp01((y - wavy) / 26) * 0.16, tone = 0.14 + fold * 0.78 + check + weave + far - clamp01(1 - (cw - x) / 90) * 0.18;
      return hash(x >> 1, y >> 1, 56) < 0.004 ? rgb('#5c4a44') : cloth[step(6, tone + dither(x, y) * 0.02, x, y)];
    });
    ctx.globalAlpha = 0.5; ctx.drawImage(c, cx + 3, cy + 4); ctx.globalAlpha = 1; ctx.drawImage(c, cx, cy);
    // The unhooked latch at the front.
    fill('#1a1418', w / 2 - 15, h - 18, 30, 16); fill('#a4683e', w / 2 - 12, h - 16, 24, 5); fill('#7e4e32', w / 2 - 12, h - 11, 24, 6); fill('#1a1418', w / 2 - 4, h - 12, 8, 4);
  });
}
