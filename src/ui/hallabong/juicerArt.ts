// The lever press: cast iron under chipped mint enamel, with a brass gear, a steel cup and a turned
// wooden grip. The frame is one texture, the ram and the cup's front lip are others, and the lever and
// rod are redrawn each frame at their real angle so they stay square-pixel crisp.
import Phaser from 'phaser';
import { bayer } from '../art';
import { Px, clamp01, hash, texture } from './px';

export const JX = 250; // cup, spout and ram centre
export const CUP_Y = 150; // where a half's cut face rests
export const SPOUT_Y = 172;
export const GLASS_BASE = 214; // foot of the glass under the spout
export const PIVOT = { x: 276, y: 82 };
const HEAD_Y = 98; // underside of the head, where the rod comes out
const RAM_W = 56, RAM_H = 17;
export const RAM_UP = 118; // ram underside at rest

const MINT = [0x14403e, 0x256259, 0x3d8b7b, 0x62b39e, 0x93d8c2, 0xccf3e2];
const STEEL = [0x3d4a56, 0x64747f, 0x8fa0a8, 0xbccbce, 0xe6f0ee, 0xffffff];
const BRASS = [0x5e3a10, 0x98641c, 0xcf9430, 0xf0c25c, 0xffe9a8];

const pick = (ramp: number[], v: number, x: number, y: number) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(clamp01(v) * (ramp.length - 1) + bayer(x, y))))];
/** Brightness across a round bar, lit from the left. */
const round = (e: number) => 0.92 - Math.abs(e + 0.35) * 0.72 + (e > 0.82 ? 0.18 : 0);

function bar(p: Px, x: number, y: number, w: number, h: number, ramp: number[], across: 'x' | 'y' = 'x'): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const e = across === 'x' ? ((i + 0.5) / w) * 2 - 1 : ((j + 0.5) / h) * 2 - 1;
    p.set(x + i, y + j, pick(ramp, round(e), x + i, y + j));
  }
}

const cupHalf = (y: number) => (y < 160 ? 28 - (y - 150) ** 2 * 0.09 : Math.max(5, 19 - (y - 160) * 2.2));

function paintFrame(): Px {
  const p = new Px(480, 270);
  // Foot: a heavy oval plate with a rim to catch drips.
  for (let y = 206; y < 232; y++) for (let x = 192; x < 318; x++) {
    const d = ((x - 256) / 58) ** 2 + ((y - 214) / 10) ** 2, low = ((x - 256) / 58) ** 2 + ((y - 220) / 10) ** 2;
    const v = 0.72 - (x - 256) / 150;
    if (d <= 1) p.set(x, y, d > 0.84 ? pick(MINT, v + 0.25, x, y) : pick(MINT, v - 0.16, x, y));
    else if (low <= 1 && y > 210) p.set(x, y, pick(MINT, v - 0.42, x, y));
  }
  p.ellipse(JX, 214, 17, 4, 0x1c514b, 0.8);
  // Column, flared at foot and head.
  for (let y = 78; y < 213; y++) {
    const w = Math.round(13 + Math.max(0, y - 192) * 0.5 + Math.max(0, 100 - y) * 0.2);
    bar(p, 290 - Math.floor(w / 2), y, w, 1, MINT);
  }
  // Head casting reaches over the cup; a shelf arm holds the cup.
  for (let x = 232; x < 300; x++) {
    const top = 72 + Math.max(0, 246 - x) * 0.7, bot = HEAD_Y - Math.max(0, x - 268) * 0.1;
    for (let y = Math.round(top); y < bot; y++) p.set(x, y, pick(MINT, round(((y - top) / (bot - top)) * 2 - 1), x, y));
  }
  bar(p, 272, 151, 20, 9, MINT, 'y');
  p.rect(240, HEAD_Y - 2, 20, 4, 0x256259); p.rect(240, HEAD_Y - 2, 20, 1, 0x93d8c2); // rod collar
  // A brass plate riveted to the head: a little tangerine.
  p.ellipse(253, 85, 8, 6, 0x98641c); p.ellipse(253, 85, 7, 5, 0xf0c25c); p.ellipse(253, 86, 4, 3, 0xe2700e); p.rect(252, 82, 2, 2, 0xe2700e); p.rect(254, 81, 3, 1, 0x3d8b46); p.set(251, 85, 0xffc24a);
  // Chips where the iron shows through.
  for (let i = 0; i < 26; i++) {
    const x = Math.round(286 + hash(i, 3) * 10), y = Math.round(104 + hash(3, i) * 100);
    if (hash(i, i) > 0.45 && p.alpha(x, y)) { p.rect(x, y, 1 + (i % 2), 1 + (i % 3 === 0 ? 1 : 0), 0x3a3430); p.set(x, y + 1 + (i % 3 === 0 ? 1 : 0), 0xccf3e2, 0.6); }
  }
  p.outline(0x0d2a2a);
  // Inside of the steel cup with its ridged cone; the front lip is a separate texture.
  p.ellipse(JX, CUP_Y - 1, 30, 7, 0x2a3640); p.ellipse(JX, CUP_Y - 1, 29, 6, 0xdfeae8); p.ellipse(JX, CUP_Y, 27, 5, 0x64747f);
  for (let y = 0; y < 15; y++) for (let x = -Math.round(3 + y * 0.8); x <= 3 + y * 0.8; x++) p.set(JX + x, CUP_Y - 12 + y, pick(STEEL, 0.75 - x * 0.03 + ((x + 40) % 4 === 0 ? -0.3 : 0), x + 40, y));
  return p;
}

function paintCup(): Px {
  const p = new Px(480, 270);
  for (let y = CUP_Y; y <= SPOUT_Y; y++) {
    const hw = cupHalf(y);
    for (let x = -Math.ceil(hw); x <= hw; x++) {
      if (y < CUP_Y + 6 && (x / 29) ** 2 + ((y - CUP_Y + 1) / 6) ** 2 < 1) continue; // open mouth
      p.set(JX + x, y, pick(STEEL, round(x / hw) + (y > 160 ? -0.08 : 0), JX + x, y));
    }
  }
  for (let x = -29; x <= 29; x++) { const y = CUP_Y - 1 + Math.sqrt(1 - (x / 29.5) ** 2) * 6; p.set(JX + x, y, x < 6 ? 0xffffff : 0xbccbce); p.set(JX + x, y + 1, 0x64747f); }
  p.outline(0x25323c);
  return p;
}

const paintRam = (): Px => {
  const p = new Px(RAM_W, RAM_H);
  for (let y = 1; y < RAM_H - 1; y++) {
    const hw = y < 5 ? 8 : 8 + 18 * Math.sqrt(Math.min(1, (y - 4) / 8));
    for (let x = -Math.floor(hw); x <= hw; x++) p.set(28 + x, y, pick(STEEL, round(x / hw) - (y > RAM_H - 4 ? 0.25 : 0), x + 28, y));
  }
  p.outline(0x25323c);
  return p;
};

export class Juicer {
  private ram: Phaser.GameObjects.Image;
  private g: Phaser.GameObjects.Graphics;
  private rod: Phaser.GameObjects.Graphics;
  /** Wooden grip, for dragging and for the hint. */
  grip = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene) {
    scene.add.image(0, 0, texture(scene, 'hb-juicer', paintFrame)).setOrigin(0).setDepth(10);
    this.rod = scene.add.graphics().setDepth(13);
    this.ram = scene.add.image(JX, 0, texture(scene, 'hb-ram', paintRam)).setOrigin(0.5, 1).setDepth(14);
    scene.add.image(0, 0, texture(scene, 'hb-cup', paintCup)).setOrigin(0).setDepth(15);
    this.g = scene.add.graphics().setDepth(17);
    this.pose(0, RAM_UP);
  }

  /** press 0-1 swings the lever; ramY is the underside of the ram. */
  pose(press: number, ramY: number): void {
    this.ram.setY(Math.round(ramY));
    const r = this.rod.clear(), len = Math.round(ramY) - RAM_H + 2 - HEAD_Y;
    if (len > 0) r.fillStyle(0x25323c, 1).fillRect(JX - 5, HEAD_Y + 2, 10, len).fillStyle(0x8fa0a8, 1).fillRect(JX - 4, HEAD_Y + 2, 8, len).fillStyle(0xf4fbfa, 1).fillRect(JX - 3, HEAD_Y + 2, 2, len).fillStyle(0x64747f, 1).fillRect(JX + 2, HEAD_Y + 2, 2, len);
    for (let y = HEAD_Y + 4; y < HEAD_Y + 2 + len; y += 3) r.fillStyle(0x3d4a56, 1).fillRect(JX, y, 4, 1); // rack teeth

    const g = this.g.clear();
    const a = -0.98 + press * 1.12, cx = Math.cos(a), cy = Math.sin(a);
    const at = (d: number, off = 0) => [Math.round(PIVOT.x + cx * d - cy * off), Math.round(PIVOT.y + cy * d + cx * off)] as const;
    const stroke = (from: number, to: number, s: number, c: number, off = 0) => { g.fillStyle(c, 1); for (let d = from; d <= to; d += 0.8) { const [x, y] = at(d, off); g.fillRect(x - Math.floor(s / 2), y - Math.floor(s / 2), s, s); } };
    stroke(0, 62, 8, 0x25323c); stroke(0, 62, 6, 0x64747f); stroke(0, 62, 4, 0xbccbce); stroke(0, 62, 1, 0xffffff, -1.4);
    // Turned grip: tangerine wood with two rings.
    const swell = (d: number) => 3.6 + 1.9 * Math.sin(((d - 58) / 26) * Math.PI);
    const turned = (grow: number, shift: number, c: number) => { g.fillStyle(c, 1); for (let d = 58 - grow; d <= 84 + grow; d += 1) { const [x, y] = at(d, shift); g.fillCircle(x + 0.5, y + 0.5, Math.max(1, swell(clamp(d)) + grow)); } };
    const clamp = (d: number) => Math.max(58, Math.min(84, d));
    turned(1, 0, 0x3f1c08); turned(0, 0, 0x9c4a14); turned(-1.4, -0.8, 0xc96a20);
    stroke(62, 80, 1, 0xffc98a, -2.4);
    for (const ring of [62, 79]) for (let o = -swell(ring); o <= swell(ring); o += 0.7) { const [x, y] = at(ring, o); g.fillStyle(o < 0 ? 0xffe09a : 0xc98a2c, 1).fillRect(x, y, 2, 2); }
    // Brass gear turning on its pin.
    for (let k = 0; k < 10; k++) { const t = a + (k / 10) * Math.PI * 2; g.fillStyle(0x5e3a10, 1).fillRect(Math.round(PIVOT.x + Math.cos(t) * 12) - 2, Math.round(PIVOT.y + Math.sin(t) * 12) - 2, 5, 5).fillStyle(BRASS[2], 1).fillRect(Math.round(PIVOT.x + Math.cos(t) * 12) - 1, Math.round(PIVOT.y + Math.sin(t) * 12) - 1, 3, 3); }
    for (const [rad, c] of [[12, BRASS[0]], [11, BRASS[2]], [8, BRASS[1]], [7, BRASS[3]], [3, BRASS[0]], [2, BRASS[4]]]) g.fillStyle(c, 1).fillCircle(PIVOT.x + 0.5, PIVOT.y + 0.5, rad);
    g.fillStyle(BRASS[4], 1).fillRect(PIVOT.x - 6, PIVOT.y - 5, 4, 1);
    const [gx, gy] = at(71);
    this.grip = { x: gx, y: gy };
  }
}
