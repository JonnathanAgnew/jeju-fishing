// The diver: the player in a black haenyeo wetsuit, round mask, lead belt and yellow fins, bitchang
// (pry iron) in hand. Drawn as a jointed figure into a small canvas each frame, so the body turns,
// rolls, kicks and levers at any angle while every pixel stays on the grid. Measures are world units; the canvas has
// SPRITE_DENSITY pixels to each.
import Phaser from 'phaser';
import { HAIR_COLORS, SKIN_TONES } from '../../config/avatarData';
import type { AvatarSettings } from '../../state/GameState';
import { ramp, type Ramp } from '../avatar/color';
import { mix } from '../fish/raster';
import { hash } from '../hallabong/px';
import { addHiResTexture, SPRITE_DENSITY as D } from '../hires';

export interface DiverPose {
  mode: 'swim' | 'pry' | 'float' | 'limp';
  heading: number; // radians, the way the body points
  roll: number; // 1 = belly on the clockwise side (facing right), -1 = facing left; between = rolling over
  look: number; // radians, the way the face points
  stroke: number; // 0-1 through the arm pull, then a long glide
  kick: number; // leg phase, radians
  effort: number; // 0 drifting .. 1 swimming hard
  lever: number; // 0-1 pull on the pry iron
  aim?: { x: number; y: number }; // tip of the iron, relative to the diver
  haul: number; // things in the hip net
  t: number;
  flash: boolean; // stung
}

const SIZE = 104, MID = SIZE / 2, PX = SIZE * D;
/** Six steps of light from a ramp of four. Above the top one it catches the sun. */
const shade = (c: Ramp, l: number): number => (l > 0.84 ? c[3] : l > 0.6 ? mix(c[2], c[3], 0.5) : l > 0.15 ? c[2] : l > -0.25 ? mix(c[1], c[2], 0.5) : l > -0.66 ? c[1] : mix(c[0], c[1], 0.5));
const INK = 0x0b1626;
const SUIT: Ramp = [0x141b2d, 0x202b42, 0x34476a, 0x7fb0c4];
const FIN: Ramp = [0x8a4a12, 0xd98a1e, 0xffc93c, 0xfff0a0];
const STEEL: Ramp = [0x3a4658, 0x7c8ea0, 0xc4d2da, 0xffffff];
const TAPE: Ramp = [0x7c1c1c, 0xc23a2c, 0xf0603c, 0xffb090];
const LEAD: Ramp = [0x4a5260, 0x7a8492, 0xaab4bc, 0xe2eaea];

type Hair = 'short' | 'crop' | 'none' | 'bun' | 'twin' | 'cloud' | 'tail' | 'long' | 'wrap' | 'beanie' | 'hawk';
const STYLES: Record<AvatarSettings['body'], Hair[]> = {
  male: ['crop', 'short', 'short', 'short', 'cloud', 'hawk', 'long', 'bun', 'cloud', 'beanie'],
  female: ['short', 'short', 'tail', 'twin', 'long', 'tail', 'cloud', 'long', 'wrap', 'twin'],
};

export class Diver {
  readonly img: Phaser.GameObjects.Image;
  private tex: Phaser.Textures.CanvasTexture;
  private id = new ImageData(PX, PX);
  private buf = new Uint32Array(this.id.data.buffer);
  private skin: Ramp;
  private hair: Ramp;
  private style: Hair;

  constructor(private scene: Phaser.Scene, a: AvatarSettings, depth: number) {
    this.skin = ramp(SKIN_TONES[a.skin]?.color ?? SKIN_TONES[3].color);
    this.hair = ramp(HAIR_COLORS[a.hairColor]?.color ?? HAIR_COLORS[0].color);
    this.style = STYLES[a.body]?.[a.hair] ?? 'short';
    if (this.style === 'wrap') this.hair = [0x8e98a4, 0xc4ccd0, 0xf2f2ea, 0xffffff];
    const c = document.createElement('canvas'); c.width = c.height = PX;
    this.tex = addHiResTexture(scene, 'reef-diver', c);
    this.img = scene.add.image(0, 0, 'reef-diver').setDepth(depth);
  }

  /** One texture pixel, at a place in world units. */
  private put(x: number, y: number, c: number): void {
    x = Math.round(x * D); y = Math.round(y * D);
    if (x < 1 || y < 1 || x >= PX - 1 || y >= PX - 1) return;
    this.buf[y * PX + x] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16);
  }

  /** A tapered limb, lit from above, with a dark seam so it reads against the body behind it. */
  private limb(x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, c: Ramp, seam = true): void {
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1, m = Math.max(r0, r1) + 1.2;
    for (let y = Math.floor(Math.min(y0, y1) - m); y <= Math.max(y0, y1) + m; y += 1 / D) for (let x = Math.floor(Math.min(x0, x1) - m); x <= Math.max(x0, x1) + m; x += 1 / D) {
      const k = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L2)), ox = x - x0 - dx * k, oy = y - y0 - dy * k, d = Math.hypot(ox, oy), r = r0 + (r1 - r0) * k;
      if (d > r + (seam ? 0.55 : 0)) continue;
      if (d > r) { this.put(x, y, c[0]); continue; }
      const l = (-oy - ox * 0.35) / Math.max(1, r);
      this.put(x, y, shade(c, l));
    }
  }
  private line(x0: number, y0: number, x1: number, y1: number, c: number, c2 = c): void { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * D) || 1; for (let i = 0; i <= n; i++) this.put(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, i % 3 ? c : c2); }

  draw(p: DiverPose): void {
    this.buf.fill(0);
    const hx = Math.cos(p.heading), hy = Math.sin(p.heading), roll = Math.abs(p.roll) < 0.25 ? 0.25 * (p.roll < 0 ? -1 : 1) : p.roll;
    const nx = -hy * roll, ny = hx * roll; // toward the belly
    const at = (u: number, v: number): [number, number] => [MID + hx * u + nx * v, MID + hy * u + ny * v];
    const go = (o: [number, number], a: number, len: number): [number, number] => [o[0] + (hx * Math.cos(a) + nx * Math.sin(a)) * len, o[1] + (hy * Math.cos(a) + ny * Math.sin(a)) * len];
    // Two-bone reach: where the elbow goes for a hand at (tx, ty).
    const elbow = (s: [number, number], tx: number, ty: number, a: number, b: number, bend: number): [[number, number], [number, number]] => {
      let dx = tx - s[0], dy = ty - s[1], d = Math.hypot(dx, dy) || 1; const max = a + b - 0.4;
      if (d > max) { dx *= max / d; dy *= max / d; d = max; }
      const k = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - k * k)) * bend;
      return [[s[0] + (dx * k) / d - (dy * h) / d, s[1] + (dy * k) / d + (dx * h) / d], [s[0] + dx, s[1] + dy]];
    };
    const bend = roll < 0 ? -1 : 1, floaty = p.mode === 'float', limp = p.mode === 'limp', pry = p.mode === 'pry';
    const amp = limp ? 0.12 : pry ? 0.22 : floaty ? 0.3 : 0.12 + p.effort * 0.4;
    const flex = Math.sin(p.kick * 0.5) * 0.8 * p.effort;

    const hip = at(-6, flex), chest = at(5, -flex * 0.6), neck = at(8.5, -0.4);
    const leg = (far: boolean) => {
      const ph = p.kick + (far ? Math.PI : 0), rest = pry ? (far ? 0.55 : 0.2) : floaty ? (far ? 0.3 : -0.1) : limp ? 0.35 : 0.04;
      const a1 = Math.PI - Math.sin(ph) * amp - rest, a2 = a1 + (Math.sin(ph - 1.15) * 0.5 - 0.5) * amp * -1.5 + rest * (pry ? 1.5 : 0.5), a3 = a2 + Math.sin(ph - 2.1) * amp * 1.35;
      const h = at(-6 , flex + (far ? -0.8 : 0.8)), k = go(h, a1, 8), f = go(k, a2, 8), tip = go(f, a3, 5), end = go(tip, a3 + Math.sin(ph - 2.7) * amp * 0.9, 6);
      const s: Ramp = far ? [SUIT[0], SUIT[0], SUIT[1], SUIT[2]] : SUIT, fin: Ramp = far ? [FIN[0], FIN[0], FIN[1], FIN[1]] : FIN;
      this.limb(f[0], f[1], tip[0], tip[1], 1.2, 1.8, fin); this.limb(tip[0], tip[1], end[0], end[1], 1.8, 2.3, fin, false);
      this.limb(k[0], k[1], f[0], f[1], 2, 1.4, s); this.limb(h[0], h[1], k[0], k[1], 2.8, 2.1, s);
    };
    const pull = p.stroke < 0.34 ? p.stroke / 0.34 : p.stroke < 0.58 ? 1 - (p.stroke - 0.34) / 0.24 : 0, reachA = 0.1 + pull * pull * 2.5 * p.effort;
    const arm = (far: boolean) => {
      const s = at(6.2, far ? -0.4 : 1), c: Ramp = far ? [SUIT[0], SUIT[0], SUIT[1], SUIT[2]] : SUIT;
      let hand: [number, number];
      if (pry && p.aim) { const dx = p.aim.x + MID - s[0], dy = p.aim.y + MID - s[1], d = Math.hypot(dx, dy) || 1, back = (far ? 13 : 9) + p.lever * 2.5, side = (0.6 - p.lever) * 4 * bend; hand = [p.aim.x + MID - (dx / d) * back - (dy / d) * side, p.aim.y + MID - (dy / d) * back + (dx / d) * side]; }
      else if (floaty) hand = far ? [MID - 12, MID - 12 + Math.sin(p.t * 1.5)] : go(s, 2.2 + Math.sin(p.t * 1.8) * 0.4, 11);
      else if (limp) hand = go(s, far ? 0.5 : 1.1 + Math.sin(p.t * 2) * 0.15, 12);
      else { const a = reachA + (far ? 0.14 : 0) + (1 - p.effort) * (0.9 + Math.sin(p.t * 1.9 + (far ? 1.5 : 0)) * 0.25); hand = go(s, a, 14 - pull * 2.4); }
      const [e, w] = elbow(s, hand[0], hand[1], 7.4, 7.6, -bend * (floaty && far ? -1 : 1));
      if (!far && !floaty && !limp) this.iron(w, p, hx, hy, reachA, nx, ny);
      this.limb(e[0], e[1], w[0], w[1], 1.7, 1.3, c); this.limb(s[0], s[1], e[0], e[1], 2, 1.7, c);
      this.limb(w[0], w[1], w[0], w[1], 1.5, 1.5, far ? [this.skin[0], this.skin[0], this.skin[1], this.skin[2]] : this.skin);
    };

    arm(true);
    this.net(at(-8, 4), p, hx, hy);
    leg(true);
    this.limb(hip[0], hip[1], chest[0], chest[1], 3.8, 4.6, SUIT);
    // Lead belt: a strap with weights, just above the hips.
    for (const v of [-3.4, -1.2, 1, 3.2]) { const b = at(-3.2, v + flex * 0.8); this.limb(b[0], b[1], b[0], b[1], 1, 1, LEAD, false); }
    // A bright stripe down the suit's side and the seam round its ribs.
    for (let k = 0; k <= 22; k++) { const b = at(-1 + k * 0.45, -2.2 + Math.sin(k * 0.22) * 0.5); this.put(b[0], b[1], 0xffc93c); }
    for (let v = -3.6; v <= 4.2; v += 0.4) { const b = at(1.4 + Math.cos(v * 0.4) * 0.8, v); this.put(b[0], b[1], SUIT[0]); }
    leg(false);
    this.limb(neck[0], neck[1], chest[0], chest[1], 2.4, 3.4, SUIT, false);
    this.head(at(13.4, -1.6), p, roll);
    arm(false);

    // One crisp outline round the whole figure.
    const src = this.buf.slice(), ink = 0xff000000 | ((INK & 255) << 16) | (INK & 0xff00) | (INK >> 16);
    for (let y = 1; y < PX - 1; y++) for (let x = 1; x < PX - 1; x++) { const i = y * PX + x; if (!src[i] && (src[i - 1] || src[i + 1] || src[i - PX] || src[i + PX])) this.buf[i] = ink; }
    if (p.flash) for (let i = 0; i < this.buf.length; i++) if (this.buf[i] && this.buf[i] !== ink) this.buf[i] = 0xffffe8ff;
    this.tex.context.putImageData(this.id, 0, 0);
    this.tex.refresh();
  }

  /** The bitchang: a flat iron bar with a red-taped grip. */
  private iron(w: [number, number], p: DiverPose, hx: number, hy: number, a: number, nx: number, ny: number): void {
    let dx = hx * Math.cos(a) + nx * Math.sin(a), dy = hy * Math.cos(a) + ny * Math.sin(a), len = 11;
    if (p.mode === 'pry' && p.aim) { dx = p.aim.x + MID - w[0]; dy = p.aim.y + MID - w[1]; len = Math.min(13, Math.hypot(dx, dy)); const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m; }
    this.limb(w[0] - dx * 3, w[1] - dy * 3, w[0] + dx * 2.5, w[1] + dy * 2.5, 0.9, 0.9, TAPE);
    this.limb(w[0] + dx * 3, w[1] + dy * 3, w[0] + dx * len, w[1] + dy * len, 0.7, 1, STEEL);
  }

  /** The small net on the hip; what it holds shows through the mesh. */
  private net(o: [number, number], p: DiverPose, hx: number, hy: number): void {
    const r = 3.4 + Math.min(9, p.haul) * 0.5, lag = Math.sin(p.t * 2.2) * 0.8, cx = o[0] - hx * r * 0.9 * p.effort + lag * 0.4, cy = o[1] + r * 0.75 - hy * 2 * p.effort;
    for (let y = -r - 1; y <= r + 1; y += 1 / D) for (let x = -r - 1; x <= r + 1; x += 1 / D) {
      const d = Math.hypot(x, y * 0.9);
      if (d > r) continue;
      if (d > r - 0.6) this.put(cx + x, cy + y, 0xc8f0c4); else if (Math.round((x + y) * D) % 4 === 0 || Math.round((x - y) * D) % 4 === 0) this.put(cx + x, cy + y, 0x2f8a78); else if (p.haul && y > r - 1.4 * Math.min(6, p.haul)) this.put(cx + x, cy + y, hash(Math.round(x / 2), Math.round(y / 2)) > 0.5 ? 0xd98a68 : 0x7a50b0);
    }
    this.line(o[0], o[1], cx, cy - r, 0xc8f0c4);
  }

  private head(o: [number, number], p: DiverPose, roll: number): void {
    const fx = Math.cos(p.look), fy = Math.sin(p.look), flip = roll < 0 ? -1 : 1, cx = -fy * -flip, cy = fx * -flip; // crown direction
    const local = (u: number, v: number): [number, number] => [o[0] + fx * u + cx * v, o[1] + fy * u + cy * v];
    const h = this.hair, sway = (k: number) => Math.sin(p.t * 3.2 - k * 0.75) * (0.5 + k * 0.24);
    const dragX = -Math.cos(p.heading) * (0.35 + p.effort), dragY = -Math.sin(p.heading) * (0.35 + p.effort) - (p.mode === 'float' ? -0.9 : 0.25), dm = Math.hypot(dragX, dragY) || 1;
    const stream = (u: number, v: number, n: number, r: number, spread: number) => { const s = local(u, v); let x = s[0], y = s[1]; for (let k = 0; k < n; k++) { const nx = x + (dragX / dm) * 1.9 - (dragY / dm) * sway(k) * spread, ny = y + (dragY / dm) * 1.9 + (dragX / dm) * sway(k) * spread; this.limb(x, y, nx, ny, r * (1 - k / (n * 1.4)), r * (1 - (k + 1) / (n * 1.4)), h, k === 0); x = nx; y = ny; } };
    if (this.style === 'long') { stream(-3, -1.5, 9, 2.6, 0.5); stream(-3.5, 1.5, 9, 2.8, 0.6); } // loose hair streams out behind
    if (this.style === 'tail') stream(-5, 3, 9, 2.1, 0.7);
    if (this.style === 'bun') { const b = local(-3.5, 6); this.limb(b[0], b[1], b[0], b[1], 2.4, 2.4, h); }
    if (this.style === 'twin') { for (const u of [-5, 0.5]) { const b = local(u, 6); this.limb(b[0], b[1], b[0], b[1], 2.3, 2.3, h); } }
    if (this.style === 'cloud') for (let i = 0; i < 9; i++) { const a = 1.35 + i * 0.33, b = local(Math.cos(a) * 5.6, Math.sin(a) * 5.6); this.limb(b[0], b[1], b[0], b[1], 2.6, 2.6, h, false); }
    if (this.style === 'wrap') { const b = local(-5.6, 2); this.limb(b[0], b[1], b[0] + dragX * 4, b[1] + dragY * 4 + sway(1), 1.6, 0.8, h); }
    const R = 6.1;
    for (let y = -8; y <= 8; y += 1 / D) for (let x = -8; x <= 8; x += 1 / D) {
      const u = x * fx + y * fy, v = x * cx + y * cy, d = Math.hypot(u, v * 1.02), l = (-y - x * 0.35) / R;
      if (d > R + 0.45) continue;
      const line = this.style === 'none' ? 99 : this.style === 'crop' ? 2.6 : 1.7;
      const hair = this.style === 'hawk' ? v > 3.4 || (v > 1 && u < -4.6) : v > line + Math.max(0, u - 2) * 0.5 || (u < -1.6 && v > -2.6);
      if (d > R) { if (hair && this.style !== 'crop') this.put(o[0] + x, o[1] + y, h[0]); continue; }
      // Locks run back from the hairline.
      const lock = hair ? (hash(Math.round(Math.atan2(v, u) * 7), 3) - 0.5) * 0.9 : 0;
      this.put(o[0] + x, o[1] + y, shade(hair ? h : this.skin, l + lock));
    }
    if (this.style === 'hawk') for (let i = 0; i < 6; i++) { const a = 1 + i * 0.36, b = local(Math.cos(a) * 6.6, Math.sin(a) * 6.6); this.limb(b[0], b[1], b[0], b[1], 1.7, 1.7, h, false); }
    if (this.style === 'beanie' || this.style === 'wrap') for (let u = -5; u <= 4; u += 0.4) { const b = local(u, 2 + Math.max(0, u - 1) * 0.3); this.put(b[0], b[1], h[1]); }
    // The mask: one big round glass, as Jeju's divers wear it. Above water it is pushed up on the forehead.
    const up = p.mode === 'float', mu = up ? 2.6 : 3.4, mv = up ? 4.9 : 0.2, ru = up ? 3 : 3.5, rv = up ? 2.5 : 4;
    if (!up) for (let u = -6; u <= 1; u += 0.4) for (const e of [0.4, 0.8, 1.2]) { const s = local(u, e + (u + 6) * 0.02); this.put(s[0], s[1], e > 1 ? 0x3a4a62 : INK); }
    for (let y = -9; y <= 9; y += 1 / D) for (let x = -9; x <= 9; x += 1 / D) {
      const u = x * fx + y * fy - mu, v = x * cx + y * cy - mv, d = Math.hypot(u / ru, v / rv);
      if (d > 1.18) continue;
      const l = -y - x * 0.4 + mu * 0.2;
      const rim = d > 0.84, glint = Math.abs(u * 0.7 - v + 1.2) < 0.55 || Math.abs(u * 0.7 - v + 2.6) < 0.25;
      this.put(o[0] + x, o[1] + y, d > 1.06 ? 0x0c1424 : rim ? (l > 2.4 ? 0x8a9cb4 : l > 0 ? 0x44546c : 0x1c283c) : glint ? 0xf4fffc : l > 1.6 ? 0xb8f4f0 : l > -1.2 ? 0x8fe6ec : 0x5cc0d4);
    }
    // Face: an eye with its white and lid, a brow, a blush and the mouth. Steps are one texture pixel.
    const s = 1 / D, skin = this.skin, mark = (u: number, v: number, c: number) => { const m = local(u, v); this.put(m[0], m[1], c); };
    const shut = p.mode === 'limp' || p.t % 3.4 < 0.12, eu = up ? 3 : 3.4, ev = up ? 0.2 : -0.4;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const lid = j === 3, u = eu + (i - 1.5) * s, v = ev + (j - 1) * s;
      if (shut ? j === 1 : lid || (i > 0 && i < 3) || j > 0) mark(u, v, shut || lid ? 0x14101e : i === 0 || i === 3 ? 0xfdf8f2 : i === 1 && j === 2 ? 0xffffff : 0x2c1e1c);
    }
    for (let i = 0; i < 4; i++) mark(eu + (i - 1.8) * s, ev + 1.9 + (i === 0 ? -s : 0), mix(h[1], 0x14101e, 0.4));
    if (up) { mark(5.9, -0.9, skin[3]); mark(5.9, -1.4, skin[1]); }
    for (const [u, v] of [[1.2, -2.6], [1.7, -2.6], [2.2, -2.6], [1.7, -3.1]]) mark(u, v, mix(skin[2], 0xe8605a, 0.45));
    const my = up ? -3 : -4.5, mu0 = up ? 3.6 : 3;
    for (let i = 0; i < 4; i++) mark(mu0 + i * s, my + (up && (i === 0 || i === 3) ? s : 0), mix(skin[0], 0x6a1c28, 0.5));
    if (up) for (const i of [1, 2]) mark(mu0 + i * s, my - s, mix(skin[2], 0xe05a5a, 0.5));
  }

  destroy(): void { this.img.destroy(); if (this.scene.textures.exists('reef-diver')) this.scene.textures.remove('reef-diver'); }
}
