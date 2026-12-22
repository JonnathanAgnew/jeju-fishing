// The customers: three Jungmun regulars drawn as big pixel busts, leaning on the shack's window sill.
// Painted from simple shapes into an index grid, then outlined, so they stay crisp at 1 world px.
import Phaser from 'phaser';
import type { SurferLook } from '../../config/surfboardData';
import { css, rgb } from '../art';

const FW = 72, FH = 66;
type Face = 'calm' | 'blink' | 'happy';

interface Style { skin: [number, number, number]; hair: [number, number, number]; top: [number, number, number]; trim: number; }
const STYLES: Record<SurferLook, Style> = {
  bora: { skin: [0xe6a878, 0xc27c56, 0xf8caa0], hair: [0x5a3426, 0x3a2024, 0x9a6438], top: [0x2c3c62, 0x1d2746, 0x4a6290], trim: 0xf07a66 },
  dol: { skin: [0xc98a5c, 0x9a603f, 0xe6b080], hair: [0xe8e6de, 0xb4b6bc, 0xffffff], top: [0xf2a83c, 0xc4742c, 0xffd47a], trim: 0xfff4da },
  jun: { skin: [0xd8976a, 0xae6a4a, 0xf0ba8c], hair: [0x28242e, 0x17141f, 0x4a4656], top: [0xe8efe8, 0xb0c4c4, 0xffffff], trim: 0x2fa89e },
};

function paint(who: SurferLook, face: Face): (number | null)[][] {
  const g: (number | null)[][] = Array.from({ length: FH }, () => Array(FW).fill(null));
  const s = STYLES[who];
  const set = (x: number, y: number, c: number) => { x = Math.round(x); y = Math.round(y); if (x >= 1 && y >= 1 && x < FW - 1 && y < FH) g[y][x] = c; };
  const box = (x: number, y: number, w: number, h: number, c: number) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };
  const oval = (cx: number, cy: number, rx: number, ry: number, c: [number, number, number], y0 = -99, y1 = 99) => {
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const d = (x / rx) ** 2 + (y / ry) ** 2;
      if (d > 1.02 || cy + y < y0 || cy + y > y1) continue;
      const l = x / rx * 0.8 + y / ry * 0.45; // light from the open sea on the left
      set(cx + x, cy + y, l > 0.52 ? c[1] : l < -0.62 ? c[2] : c[0]);
    }
  };
  const cx = 36, top = who === 'dol' ? 17 : 15;
  const hy = top + 13; // head centre
  // Hair behind the head.
  if (who === 'bora') { oval(cx, hy + 1, 16, 17, s.hair); box(cx - 16, hy + 4, 8, 15, s.hair[0]); box(cx + 9, hy + 4, 7, 14, s.hair[1]); for (let i = 0; i < 4; i++) box(cx - 15 + i * 2, hy + 6 + i, 1, 11 - i, s.hair[2]); }
  if (who === 'jun') { oval(cx, hy, 15, 16, s.hair); box(cx - 14, hy + 3, 6, 10, s.hair[0]); box(cx + 9, hy + 3, 6, 9, s.hair[1]); }
  // Torso and shoulders.
  for (let y = 46; y < FH; y++) { const hw = Math.min(26, 11 + Math.sqrt((y - 45) * 24)); for (let x = -hw; x <= hw; x++) set(cx + x, y, x > hw * 0.6 ? s.top[1] : x < -hw * 0.72 ? s.top[2] : s.top[0]); }
  if (who === 'bora') { box(cx - 6, 46, 13, 4, s.top[1]); box(cx - 1, 50, 2, 16, 0x9fb4cc); for (let y = 52; y < FH; y++) { set(cx - 19, y, s.trim); set(cx - 18, y, s.trim); set(cx + 18, y, s.trim); set(cx + 19, y, s.trim); } }
  if (who === 'jun') { for (let y = 50; y < FH; y += 5) box(cx - 25, y, 51, 2, s.trim); for (let y = 46; y < FH; y++) if (g[y][cx - 26] === s.trim) set(cx - 26, y, s.top[0]); }
  if (who === 'dol') { // aloha shirt
    for (let y = 48; y < FH; y += 6) for (let x = 12 + ((y / 6) % 2) * 5; x < 62; x += 10) if (g[y][x] !== null) { box(x, y, 3, 3, s.trim); set(x + 1, y + 1, 0xe25a4c); }
    for (let k = 0; k < 9; k++) { box(cx - 7 + k * 0.7, 46 + k, 2, 2, s.trim); box(cx + 6 - k * 0.7, 46 + k, 2, 2, s.trim); }
    for (let k = 0; k < 7; k++) box(cx - 5 + k * 0.7, 46 + k, 11 - k * 1.4, 1, s.skin[0]);
  }
  // Neck, ears, head.
  box(cx - 5, hy + 10, 11, 9, s.skin[1]); box(cx - 5, hy + 10, 3, 9, s.skin[0]);
  oval(cx - 12, hy + 1, 2, 3, s.skin); oval(cx + 12, hy + 1, 2, 3, [s.skin[1], s.skin[1], s.skin[1]]);
  oval(cx, hy, 12, 13, s.skin);
  // Face.
  const ey = hy + 1, eye = 0x221c2a;
  for (const d of [-5, 5]) {
    if (face === 'calm') { box(cx + d - 1, ey - 1, 3, 4, eye); set(cx + d - 1, ey - 1, 0xffffff); }
    else if (face === 'blink') box(cx + d - 1, ey + 1, 4, 1, eye);
    else { set(cx + d - 2, ey + 1, eye); box(cx + d - 1, ey, 3, 1, eye); set(cx + d + 2, ey + 1, eye); }
    box(cx + d - 2, ey - 5 - (face === 'happy' ? 1 : 0), 5, who === 'dol' ? 2 : 1, who === 'dol' ? s.hair[0] : s.hair[1]);
  }
  box(cx, ey + 3, 2, 2, s.skin[1]); set(cx - 1, ey + 4, s.skin[1]);
  box(cx - 9, ey + 4, 3, 2, 0xe8866a); box(cx + 7, ey + 4, 3, 2, 0xd8745e);
  if (face === 'happy') { box(cx - 4, ey + 7, 9, 1, eye); box(cx - 3, ey + 8, 7, 2, 0xffffff); box(cx - 2, ey + 10, 5, 1, eye); } else { box(cx - 2, ey + 8, 5, 1, eye); set(cx + 3, ey + 7, eye); }
  // Hair, hats and extras in front.
  if (who === 'bora') {
    for (let x = -13; x <= 13; x++) { const y0 = hy - Math.sqrt(Math.max(0, 1 - (x / 14.5) ** 2)) * 15, y1 = hy - 6 - Math.max(0, 5 - Math.abs(x + 5)) * 0.9 + (Math.abs(x) > 10 ? 9 : 0); for (let y = y0; y < y1; y++) set(cx + x, y, (x + 14) % 5 === 0 ? s.hair[2] : x > 7 ? s.hair[1] : s.hair[0]); }
    box(cx + 8, hy - 8, 5, 5, 0xffffff); box(cx + 9, hy - 9, 3, 7, 0xffffff); box(cx + 9, hy - 7, 3, 3, 0xffc83a); // camellia behind the ear
  } else if (who === 'jun') {
    for (let x = -13; x <= 13; x++) { const y0 = hy - Math.sqrt(Math.max(0, 1 - (x / 14) ** 2)) * 15, y1 = hy - 5 + ((x + 13) % 6 < 3 ? 2 : -1) + (Math.abs(x) > 10 ? 8 : 0); for (let y = y0; y < y1; y++) set(cx + x, y, (x + 13) % 6 === 1 ? s.hair[2] : s.hair[0]); }
    box(cx - 3, ey + 2, 8, 3, 0xf4f8f4); box(cx - 1, ey + 1, 4, 1, 0xf4f8f4); // zinc on the nose
    for (let k = -7; k <= 7; k++) set(cx + k, 47 + Math.round((49 - k * k) / 12), k % 2 ? 0xfff4da : 0xe6b060); // shell necklace
  } else {
    oval(cx, ey + 6, 7, 2, s.hair); box(cx - 7, ey + 6, 3, 3, s.hair[0]); box(cx + 5, ey + 6, 3, 3, s.hair[1]); // moustache
    box(cx - 2, ey + 9, 5, 1, face === 'happy' ? 0xffffff : eye);
    const hat: [number, number, number] = [0x4f8f86, 0x32686a, 0x86c4b0]; // bucket hat
    for (let y = 0; y < 12; y++) { const hw = 9 + y * 0.35; for (let x = -hw; x <= hw; x++) set(cx + x, hy - 16 + y, x > hw * 0.5 ? hat[1] : x < -hw * 0.6 ? hat[2] : hat[0]); }
    box(cx - 13, hy - 6, 27, 2, s.trim);
    for (let y = 0; y < 4; y++) for (let x = -15 - y; x <= 15 + y; x++) set(cx + x, hy - 5 + y, x > 6 ? hat[1] : y === 0 ? hat[2] : hat[0]);
  }
  // Folded arms on the sill: the far forearm behind, the near one across it, a hand tucked over.
  const arm = who === 'bora' ? s.top : s.skin, ink = 0x3a2230;
  const forearm = (x0: number, y0: number, x1: number, y1: number) => {
    for (let x = x0 - 4; x <= x1 + 4; x++) {
      const f = Math.max(0, Math.min(1, (x - x0) / (x1 - x0))), y = y0 + (y1 - y0) * f;
      const cap = x < x0 ? (x0 - x) / 4 : x > x1 ? (x - x1) / 4 : 0, r = 4.6 * Math.sqrt(Math.max(0, 1 - cap * cap));
      for (let k = -r - 1; k <= r + 1; k++) set(x, y + k, Math.abs(k) > r ? (who === 'bora' ? 0x141b30 : ink) : k < -r + 1.6 ? arm[2] : k > r - 2 ? arm[1] : arm[0]);
    }
  };
  forearm(30, 59, 57, 63);
  forearm(15, 63, 42, 59);
  for (const [x, y, w] of [[43, 55, 6], [44, 57, 7], [44, 59, 7], [43, 61, 6]]) { box(x, y, w, 2, s.skin[0]); set(x + w, y + 1, ink); box(x + 1, y, w - 2, 1, s.skin[2]); }
  if (who === 'jun') box(18, 58, 3, 8, 0xf07a66); // leash cuff
  return g;
}

/** The surfer at the window, elbows on the sill at (x, sillY). */
export class SurferBust {
  private img: Phaser.GameObjects.Image;
  private y: number;
  private blinkAt = 2;
  private mood: 'calm' | 'happy' = 'calm';

  constructor(scene: Phaser.Scene, private who: SurferLook, x: number, sillY: number, private still: boolean) {
    for (const face of ['calm', 'blink', 'happy'] as Face[]) {
      const key = this.key(face);
      if (scene.textures.exists(key)) continue;
      const g = paint(who, face), t = scene.textures.createCanvas(key, FW, FH)!, c = t.getContext();
      for (let y = 0; y < FH; y++) for (let px = 0; px < FW; px++) {
        const v = g[y][px];
        const edge = v === null && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy]?.[px + dx] != null);
        if (v === null && !edge) continue;
        c.fillStyle = css(rgb(v ?? 0x1e2138)); c.fillRect(px, y, 1, 1);
      }
      t.refresh();
    }
    this.y = sillY - FH + 1;
    this.img = scene.add.image(Math.round(x - FW / 2), this.y, this.key('calm')).setOrigin(0).setDepth(3);
  }
  private key(f: Face): string { return `surfer-${this.who}-${f}`; }
  setMood(m: 'calm' | 'happy'): void { this.mood = m; }
  update(t: number): void {
    if (t > this.blinkAt + 0.14) this.blinkAt = t + 1.8 + Math.random() * 3;
    this.img.setTexture(this.key(this.mood === 'happy' ? 'happy' : t > this.blinkAt ? 'blink' : 'calm'));
    const hop = this.mood === 'happy' ? Math.round(Math.abs(Math.sin(t * 5)) * 2) : Math.sin(t * 1.6) > 0.2 ? 1 : 0;
    this.img.y = this.y + (this.still ? 1 : this.mood === 'happy' ? 2 - hop : hop);
  }
}
