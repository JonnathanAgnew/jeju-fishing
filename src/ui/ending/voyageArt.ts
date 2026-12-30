// Pictures for the 2D crossing (a 240x135 stage, like the morning vignette) and for the cabin window, which both
// renderers show.
import type { Ctx, RGB } from '../paint/pixels';
import { canvasOf, clamp01, D, hash, mixRgb, noise, perPixel, ramp, rgb, step, stroke } from '../paint/pixels';
import { paintFar, paintNear } from './coveArt';
import { paintChain, paintPendant } from './keepsakes';

export const VW = 240, VH = 135;
/** The horizon out at sea, and through the cabin window. */
export const SEA_Y = 78, SILL_Y = 96;
/** The cabin window's glass. */
export const PANE = { x: 62, y: 18, w: 116, h: 70 };

export type Light = 'dusk' | 'night' | 'dawn';
export const SKIES: Record<Light, string[]> = {
  dusk: ['#2c2c62', '#4a3c7c', '#7a4886', '#ae5882', '#dc7478', '#f49a6a', '#fcc27a'],
  night: ['#060820', '#0a0d2c', '#10153c', '#181f4e', '#232c62', '#324078'],
  dawn: ['#4a5c9c', '#6e7cb6', '#a096c4', '#d0acc2', '#f2bfa8', '#ffd89c', '#ffeab8'],
};
export const SEAS: Record<Light, string[]> = {
  dusk: ['#f0a878', '#b86c80', '#74507e', '#46406e', '#2a2f5a'],
  night: ['#2c3a70', '#1a2654', '#101a42', '#0a1232', '#070c26'],
  dawn: ['#f6d6a4', '#a9cdb4', '#62b4aa', '#36938f', '#22747a'],
};

/** Sky down to `horizon`, then sea, filling w x h world units. */
export function paintAir(light: Light, w: number, h: number, horizon: number): HTMLCanvasElement {
  return canvasOf(w, h, (ctx, pw, ph) => {
    ramp(ctx, pw, 0, horizon * D, SKIES[light]);
    const sea = SEAS[light].map(rgb), rows = ph - horizon * D, c = document.createElement('canvas');
    c.width = pw; c.height = rows;
    perPixel(c.getContext('2d')!, pw, rows, (x, y) => sea[step(sea.length, clamp01(Math.pow(y / rows, 0.6) + (noise(x / 22, y / 2.2, 5) - 0.5) * 0.26), x, y)]);
    ctx.drawImage(c, 0, horizon * D);
    if (light !== 'night') {
      const y = (horizon - (light === 'dawn' ? 5 : 1)) * D, x = pw * (light === 'dawn' ? 0.72 : 0.2);
      for (let i = 60; i > 0; i--) { ctx.fillStyle = light === 'dawn' ? 'rgba(255,238,190,0.018)' : 'rgba(255,196,130,0.02)'; ctx.beginPath(); ctx.arc(x, y, i * 1.3, Math.PI, 0); ctx.fill(); }
      ctx.fillStyle = light === 'dawn' ? '#fffbe6' : '#ffe6ac';
      for (let i = -9; i <= 0; i++) { const r = Math.round(Math.sqrt(81 - i * i)); ctx.fillRect(Math.round(x - r), y + i, r * 2, 1); }
    }
    ctx.fillStyle = { dusk: '#ffd8a0', night: '#4a5a94', dawn: '#fff2cc' }[light]; ctx.fillRect(0, horizon * D, pw, 1);
  });
}

/** Stars with the Milky Way rising through them. */
export function paintStars(w: number, h: number, count: number): HTMLCanvasElement {
  return canvasOf(w, h, (ctx, pw, ph) => {
    const band = (x: number, y: number) => 1 - Math.abs((x - pw * 0.62) * 0.8 + (y - ph * 0.4) * 0.9) / (pw * 0.13), haze: RGB[] = [rgb('#2a3470'), rgb('#4c549a'), rgb('#8a86c0')];
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const b = band(x, y) * 0.75 + (noise(x / 16, y / 16, 7) - 0.5) * 1.1 + (noise(x / 5, y / 5, 8) - 0.5) * 0.4;
      if (b <= 0.16 || hash(x, y, 9) > b * 0.62) continue;
      const c = haze[Math.min(2, Math.floor(b * 2.6))];
      ctx.fillStyle = `rgba(${c.map(Math.round).join(',')},0.6)`; ctx.fillRect(x, y, 1, 1);
    }
    for (let i = 0; i < count; i++) {
      const x = Math.floor(hash(i, 1, 10) * pw), y = Math.floor(hash(i, 2, 10) ** 1.2 * ph), m = hash(i, 3, 10);
      ctx.fillStyle = m > 0.8 ? '#ffe8c0' : m > 0.4 ? '#ffffff' : '#a9b8ee'; ctx.fillRect(x, y, 1, 1);
      if (m > 0.93) { ctx.fillStyle = 'rgba(220,230,255,0.55)'; ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); }
    }
  });
}

/** Jeju going down behind you: Hallasan's long shield, Seongsan's crown and the harbor's lights. */
export function paintJeju(): HTMLCanvasElement {
  return canvasOf(170, 26, (ctx, pw, ph) => {
    for (let x = 0; x < pw; x++) {
      const d = (x - 130) / 130, u = (x - 292) / 22, top = Math.max(0, 40 * (1 - d * d)) * (Math.abs(x - 130) < 12 ? 1.04 : 1), crown = Math.abs(u) < 1 ? 19 : Math.max(0, 19 - (Math.abs(u) - 1) * 22);
      const t = Math.round(Math.max(top, crown, x > 8 && x < pw - 8 ? 3 : 0));
      ctx.fillStyle = '#5a3f72'; ctx.fillRect(x, ph - t, 1, t); ctx.fillStyle = '#7c5280'; ctx.fillRect(x, ph - t, 1, 1);
    }
    for (let i = 0; i < 16; i++) { ctx.fillStyle = i % 3 ? '#ffd890' : '#ffb060'; ctx.fillRect(Math.round(196 + hash(i, 0, 12) * 74), ph - 2 - Math.floor(hash(i, 1, 12) * 4), 1, 1); }
  });
}

/** The cliffs of the far shore, coming up out of the morning haze. */
export function paintLandfall(): HTMLCanvasElement {
  return canvasOf(200, 64, (ctx, pw, ph) => {
    const far = paintFar(), near = paintNear(), put = (c: HTMLCanvasElement, x: number, w: number, a: number) => {
      const h = (c.height / c.width) * w;
      ctx.drawImage(c, Math.round(x), Math.round(ph - h), Math.round(w), Math.round(h));
      ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = `rgba(236,196,176,${a})`; ctx.fillRect(Math.round(x), 0, Math.round(w), ph); ctx.globalCompositeOperation = 'source-over';
    };
    ctx.imageSmoothingEnabled = false;
    put(far[0].canvas, 20, 112, 0.5); put(far[4].canvas, 260, 120, 0.4); put(far[3].canvas, 120, 100, 0.34); put(near[2].canvas, 192, 92, 0.24); put(near[0].canvas, 292, 78, 0.14);
    ctx.clearRect(pw, 0, 1, ph);
  });
}

/** The cabin wall around the window: warm boards, a deep frame, a hook, a sill. The glass is left clear. */
export function paintCabin(): HTMLCanvasElement {
  return canvasOf(VW, VH, (ctx, w, h) => {
    const wood = ['#1d1418', '#2c1d1e', '#3e2a26', '#553a2e', '#6e4c38', '#8a6245'].map(rgb), glow = rgb('#c07a42');
    const px = PANE.x * D, py = PANE.y * D, pw = PANE.w * D, ph = PANE.h * D, r = 16;
    const inside = (x: number, y: number, grow: number) => {
      const dx = Math.max(px - grow + r - x, 0, x - (px + pw + grow - r)), dy = Math.max(py - grow + r - y, 0, y - (py + ph + grow - r));
      return Math.hypot(dx, dy) < r + 0.5;
    };
    perPixel(ctx, w, h, (x, y) => {
      if (inside(x, y, 0)) return null;
      const lamp = clamp01(1 - Math.hypot(x - 40, y - 96) / 330);
      if (inside(x, y, 9)) return mixRgb(wood[step(6, 0.42 + noise(x / 30, y / 3, 21) * 0.34 + (inside(x, y, 3) ? -0.36 : 0) + lamp * 0.2, x, y)], glow, lamp * 0.2);
      if (inside(x, y, 11)) return wood[0];
      const plank = Math.floor(y / 34), seam = y % 34 < 2;
      return mixRgb(wood[seam ? 0 : step(6, 0.16 + noise(x / 46, y / 3 + plank * 40, 22) * 0.34 + lamp * 0.34, x, y)], glow, lamp * 0.24);
    });
    const fill = (c: string, x: number, y: number, fw: number, fh: number) => { ctx.fillStyle = c; ctx.fillRect(x, y, fw, fh); };
    // Sill, with a chart rolled up and a shell from home.
    const sy = SILL_Y * D - 6; fill('#1d1418', px - 26, sy + 12, pw + 52, 6); fill('#8a6245', px - 28, sy, pw + 56, 4); fill('#6e4c38', px - 28, sy + 4, pw + 56, 8); fill('#c08a58', px - 28, sy, 90, 1);
    fill('#d8c49a', px - 14, sy - 9, 44, 9); fill('#b09a70', px - 14, sy - 3, 44, 3); fill('#8a3f3a', px + 4, sy - 9, 4, 9); fill('#f2e4c0', px - 14, sy - 9, 44, 1);
    fill('#f0d8c8', px + 50, sy - 7, 12, 7); fill('#d8a898', px + 52, sy - 7, 2, 7); fill('#d8a898', px + 57, sy - 7, 2, 7); fill('#fff4ea', px + 50, sy - 8, 9, 1);
    // The hook in the frame.
    fill('#1d1418', w / 2 - 3, py - 10, 6, 6); fill('#d0a860', w / 2 - 2, py - 9, 4, 4); fill('#d0a860', w / 2 - 1, py - 5, 2, 6);
  });
}

/** The necklace on its hook. It swings from the middle of the top edge. */
export function paintHanging(): HTMLCanvasElement {
  return canvasOf(24, 42, (ctx: Ctx, w) => {
    const c = w / 2;
    ctx.globalAlpha = 0.4; stroke(ctx, [[c, 0], [c - 9, 34], [c - 1, 58]], 1, 1, '#0a0a1c'); ctx.globalAlpha = 1;
    paintChain(ctx, [c - 1, 0], [c - 10, 34], [c - 1, 58]); paintChain(ctx, [c + 1, 0], [c + 10, 34], [c + 1, 58]);
    paintPendant(ctx, c, 57, 2);
  });
}
