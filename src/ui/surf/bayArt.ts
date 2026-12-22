// The shaping bay: a sea-bleached beach shack at Jungmun with its shutter propped open. Outside are the
// bright surf and the basalt columns; inside, weathered teal planks, paint tins, templates on the wall
// and foam dust hanging in the light over the shaping stands. Static art is painted once; the sea, light
// shafts, dust and the tools are live.
import Phaser from 'phaser';
import { drawBoard } from './boardArt';
import { bayer, css, ditherGradient, lerpRGB, rgb } from '../art';

const W = 480, H = 270;
export const WIN = { x: 164, y: 22, w: 204, h: 92 };
const SEA_Y = 62, SAND_Y = 98;
export const BOARD = { x: 240, y: 160 }; // where the board rests on the stands
const FLOOR = 208;

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const num = (c: readonly number[]) => (c[0] << 16) | (c[1] << 8) | c[2];
const mixHex = (a: number, b: number, t: number) => num(lerpRGB(rgb(a), rgb(b), Math.max(0, Math.min(1, t))));

type Ctx = CanvasRenderingContext2D;
const rect = (c: Ctx, x: number, y: number, w: number, h: number, col: number, a = 1) => { c.fillStyle = css(rgb(col), a); c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

function paintView(c: Ctx): void {
  const { x, w } = WIN;
  ditherGradient(c, x, 10, w, SEA_Y - 10, [0x6fc3e6, 0xa4dcea, 0xdff3e6, 0xfdf3d2], 9);
  // Fair-weather cloud bank sitting on the horizon.
  for (let i = 0; i < 5; i++) {
    const cx = x + 20 + i * 44, cw = 22 + hash(i, 1) * 22, ch = 5 + hash(i, 2) * 7;
    for (let k = 0; k < ch; k++) { const hw = cw * Math.sqrt(1 - (k / ch) ** 2) * (0.8 + 0.2 * hash(k, i)); rect(c, cx - hw / 2, SEA_Y - 4 - k, hw, 1, k > ch * 0.5 ? 0xffffff : 0xe8f2ee); }
  }
  ditherGradient(c, x, SEA_Y, w, SAND_Y - SEA_Y, [0x2f87b4, 0x35a9bf, 0x5fd0c6, 0xb4ecd8], 9);
  rect(c, x, SEA_Y, w, 1, 0xeaf8ee);
  ditherGradient(c, x, SAND_Y, w, 22, [0xf0d9a4, 0xe2c084], 4);
  // Jusangjeolli: hexagonal basalt columns stepping down into the surf.
  const cols: [number, number][] = [];
  for (let k = 0; k < 17; k++) cols.push([x + w - 4 - k * 6, k < 5 ? 44 - k * 1.5 : k < 9 ? 34 - (k - 5) * 3 : Math.max(5, 21 - (k - 9) * 2.4)]);
  for (const [i, [cx, ch]] of cols.entries()) {
    const h = Math.round(ch + hash(i, 4) * 6), top = SAND_Y - 6 - h + Math.round(i * 0.3);
    rect(c, cx, top, 6, h, 0x3b4050);
    rect(c, cx, top, 2, h, 0x6a7280); rect(c, cx + 5, top, 1, h, 0x23273a);
    rect(c, cx, top, 6, 2, 0x8b929a); rect(c, cx + 1, top + 2, 4, 1, 0x555c6c);
    for (let y = top + 6; y < top + h; y += 6 + Math.floor(hash(cx, y) * 6)) rect(c, cx, y, 6, 1, 0x2b3042);
    if (h > 26) { rect(c, cx, top - 1, 6, 2, 0x5f9a58); rect(c, cx + 1 + (i % 3), top - 3, 2, 2, 0x86bb62); }
  }
}

function paintShack(c: Ctx): void {
  const { x: wx, y: wy, w: ww, h: wh } = WIN;
  // Plank walls: weathered sea-teal paint, worn through to grey wood; darker below the bench line.
  for (let y = 0; y < FLOOR; y++) for (let x = 0; x < W; x++) {
    if (x >= wx && x < wx + ww && y >= wy - 10 && y < wy + wh) continue;
    const plank = Math.floor((x + 7) / 19), px = (x + 7) % 19;
    let col = mixHex(0x5f9d98, 0x4a8488, hash(plank, 3));
    if (hash(plank * 3 + Math.floor(y / 17), Math.floor((x + y * 0.13) / 3)) > 0.93 && hash(x, Math.floor(y / 3)) > 0.35) col = 0x9a948a; // chipped paint
    if (y % 9 === Math.floor(hash(plank, 9) * 9) && hash(x, y) > 0.45) col = mixHex(col, 0x2c5258, 0.25);
    if (px === 0) col = 0x23474f; else if (px === 1) col = mixHex(col, 0xd8f0e0, 0.28);
    const lit = Math.max(0, 1 - Math.hypot((x - 266) / 230, (y - 90) / 120)); // window light on the wall
    const dark = 0.1 + Math.max(0, Math.min(1, (y - 96) / 44)) * 0.34 + Math.max(0, y - 140) / 340;
    col = mixHex(col, 0x16323f, dark + (bayer(x, y) - 0.5) * 0.07 - lit * 0.28);
    c.fillStyle = css(rgb(col)); c.fillRect(x, y, 1, 1);
  }
  // Floor: sandy boards, white with foam dust under the stands.
  ditherGradient(c, 0, FLOOR, W, H - FLOOR, [0x6e6a62, 0x8b7f6c, 0x6c5c4e], 7);
  for (let y = FLOOR; y < H; y += 12) { rect(c, 0, y, W, 1, 0x3a322e, 0.7); rect(c, 0, y + 1, W, 1, 0xc0ae90, 0.35); }
  for (let i = 0; i < 900; i++) { const a = hash(i, 1) * 6.28, r = Math.sqrt(hash(i, 2)); rect(c, 240 + Math.cos(a) * r * 200, FLOOR + 14 + Math.sin(a) * r * 14, 1 + (i % 3), 1, 0xf6efdc, 0.35 + hash(i, 5) * 0.4); }
  rect(c, 0, FLOOR - 4, W, 4, 0x1b3640); rect(c, 0, FLOOR - 4, W, 1, 0x5f9a96);

  // Window frame, sill, and the propped shutter overhead.
  const F = 0xe9dfc6, Fd = 0xa9987c, Fk = 0x3a3436;
  rect(c, wx - 7, wy - 12, 7, wh + 14, F); rect(c, wx - 7, wy - 12, 1, wh + 14, Fk); rect(c, wx - 2, wy - 12, 2, wh + 14, Fd);
  rect(c, wx + ww, wy - 12, 7, wh + 14, F); rect(c, wx + ww + 6, wy - 12, 1, wh + 14, Fk); rect(c, wx + ww, wy - 12, 1, wh + 14, Fd);
  rect(c, wx - 12, wy + wh, ww + 24, 7, F); rect(c, wx - 12, wy + wh, ww + 24, 1, 0xfffbea); rect(c, wx - 12, wy + wh + 5, ww + 24, 2, Fd); rect(c, wx - 12, wy + wh + 7, ww + 24, 1, Fk);
  rect(c, wx - 9, wy + wh + 8, ww + 18, 4, 0x14303a, 0.6);
  for (let k = 0; k < 14; k++) { // underside of the shutter, sloping out
    const y = 4 + k, inset = Math.round((14 - k) * 0.6);
    rect(c, wx - 8 + inset, y, ww + 16 - inset * 2, 1, k % 5 === 4 ? 0x7a6a50 : k < 2 ? 0x4c4238 : 0xb39c74);
  }
  rect(c, wx - 8, 18, ww + 16, 3, F); rect(c, wx - 8, 21, ww + 16, 1, Fk);
  for (let y = 21; y < wy + wh; y++) rect(c, wx + ww - 10 + (y - 21) * 0.07, y, 2, 1, y % 2 ? 0x8a6a44 : 0xb58c58); // prop stick

  // Left wall: a shelf of paint tins over hanging templates.
  rect(c, 14, 96, 138, 4, 0xb08a5a); rect(c, 14, 96, 138, 1, 0xe0bd86); rect(c, 14, 100, 138, 2, 0x173039);
  const tin = (x: number, h: number, col: number) => {
    const y = 96 - h;
    rect(c, x - 1, y - 1, 17, h + 1, 0x1a2834); rect(c, x, y, 15, h, 0xc2cad0); rect(c, x, y, 3, h, 0xeef4f4); rect(c, x + 12, y, 3, h, 0x86929c);
    rect(c, x, y + 4, 15, h - 8, col); rect(c, x, y + 4, 3, h - 8, mixHex(col, 0xffffff, 0.35)); rect(c, x + 12, y + 4, 3, h - 8, mixHex(col, 0x1c2250, 0.35));
    rect(c, x + 2, y, 11, 2, col); // drips over the rim
    rect(c, x + 5, y + 2, 2, 4 + (x % 3), col);
  };
  [[20, 20, 0xe25a4c], [38, 16, 0xf2cc3c], [104, 22, 0x2f4f92], [122, 18, 0xf28a2e]].forEach(([x, h, col]) => tin(x, h, col));
  // A jar of brushes and a wax puck.
  rect(c, 62, 78, 15, 18, 0x1a2834); rect(c, 63, 80, 13, 16, 0xa9c8cc); rect(c, 64, 81, 2, 14, 0xe4f4f0);
  ([[64, 0x8a5a34, 0xf4ead2], [68, 0xc89048, 0x2fb0a6], [72, 0x6a4028, 0xe67aa4]] as const).forEach(([x, h, t], i) => { rect(c, x, 62 - i * 3, 2, 20 + i * 2, h); rect(c, x - 1, 57 - i * 3, 4, 6, t); });
  rect(c, 84, 91, 14, 5, 0x1a2834); rect(c, 85, 91, 12, 4, 0xf0e2ae); rect(c, 85, 91, 12, 1, 0xfffbe2);

  // Right wall: finished boards on pegs, nose up.
  const wall = [
    { shape: 'longboard', baseColor: '#e9dfc6', stripeColor: '#d9443c', decal: 'stripe', fins: 'none' },
    { shape: 'fish', baseColor: '#54b8ae', stripeColor: '#f8f4e6', decal: 'sunset', fins: 'none' },
  ];
  drawBoard(c, wall[0], { cx: 452, cy: 120, len: 150, half: 12, angle: -2 });
  drawBoard(c, wall[1], { cx: 416, cy: 134, len: 116, half: 13, angle: 3 });
  for (const [x, y] of [[404, 158], [426, 158], [441, 150], [463, 150]]) { rect(c, x, y, 3, 4, 0x1a2834); rect(c, x, y, 2, 3, 0xd8b478); }
  drawBoard(c, { shape: 'shortboard', baseColor: '#b98a58', stripeColor: '#8a6038', decal: 'stripe', fins: 'none' }, { cx: 38, cy: 156, len: 92, half: 8, angle: 4 }); // plywood template
  rect(c, 41, 111, 2, 3, 0xd8b478);
}

function paintStands(c: Ctx): void {
  // Two padded shaping stands. Only the far posts and pads show round the board.
  for (const cx of [128, 352]) {
    for (let k = 0; k < 11; k++) rect(c, cx - 34 + k, 246 + k * 0.4, 68 - k * 2, 1, 0x1a2228, 0.09);
    rect(c, cx - 5, 150, 10, 94, 0x2a2024); rect(c, cx - 4, 150, 8, 93, 0x9a7448); rect(c, cx - 4, 150, 2, 93, 0xd2a468); rect(c, cx + 2, 150, 2, 93, 0x6c4c32);
    for (const s of [-1, 1]) for (let k = 0; k < 24; k++) { rect(c, cx + s * (4 + k * 1.1) - 3, 222 + k, 7, 1, 0x2a2024); rect(c, cx + s * (4 + k * 1.1) - 2, 222 + k, 5, 1, s < 0 ? 0xb88c58 : 0x7c5a3a); }
    rect(c, cx - 17, 126, 34, 10, 0x1d2430); rect(c, cx - 16, 127, 32, 8, 0x6a5878); rect(c, cx - 16, 127, 32, 2, 0x9c86a4); // far pad
    rect(c, cx - 17, 188, 34, 13, 0x1d2430); rect(c, cx - 16, 189, 32, 11, 0x5c4a6c); rect(c, cx - 16, 189, 32, 2, 0x8a7496);
    rect(c, cx - 16, 194, 32, 2, 0xc9bfae); // strap of tape round the pad
    rect(c, cx - 8, 136, 16, 53, 0x3c2e34);
  }
}

const texture = (scene: Phaser.Scene, key: string, paint: (c: Ctx) => void): string => {
  if (!scene.textures.exists(key)) { const t = scene.textures.createCanvas(key, W, H)!; paint(t.getContext()); t.refresh(); }
  return key;
};

interface Mote { x: number; y: number; vx: number; vy: number; ph: number; }

export class ShapingBay {
  private sea: Phaser.GameObjects.Graphics;
  private light: Phaser.GameObjects.Graphics;
  private motes: Mote[] = [];
  /** Extra foam dust in the air, 0-1; rises while sanding. */
  dust = 0;

  constructor(scene: Phaser.Scene, private still: boolean) {
    scene.add.image(0, 0, texture(scene, 'surf-view', paintView)).setOrigin(0).setDepth(0);
    this.sea = scene.add.graphics().setDepth(1);
    scene.add.image(0, 0, texture(scene, 'surf-shack', paintShack)).setOrigin(0).setDepth(4);
    scene.add.image(0, 0, texture(scene, 'surf-stands', paintStands)).setOrigin(0).setDepth(6);
    this.light = scene.add.graphics().setDepth(12);
    for (let i = 0; i < 46; i++) this.motes.push({ x: 120 + Math.random() * 300, y: 60 + Math.random() * 150, vx: 2 + Math.random() * 4, vy: 1 + Math.random() * 3, ph: Math.random() * 6 });
  }

  update(t: number, dt: number): void {
    const g = this.sea.clear(), { x, w } = WIN, tt = this.still ? 1.4 : t;
    // Three sets of surf rolling in, growing whiter and wider toward the sand.
    for (let i = 0; i < 4; i++) {
      const f = ((tt * 0.09 + i * 0.25) % 1), y = SEA_Y + 3 + f ** 1.5 * (SAND_Y - SEA_Y - 5);
      const amp = 0.6 + f * 2, a = Math.min(1, f * 4) * (f > 0.92 ? (1 - f) / 0.08 : 1);
      for (let px = x; px < x + w; px += 2) {
        const crest = Math.sin(px * 0.045 + i * 2.1) + Math.sin(px * 0.11 + i) * 0.4;
        if (crest < -0.35 + (1 - f) * 0.5) continue;
        const yy = Math.round(y + Math.sin(px * 0.06 + i * 3) * amp);
        g.fillStyle(0xffffff, a).fillRect(px, yy, 2, f > 0.45 ? 2 : 1);
        if (f > 0.3) g.fillStyle(0x3aa7b4, 0.55 * a).fillRect(px, yy - 1, 2, 1);
        if (f > 0.55 && (px + Math.floor(tt * 9)) % 7 < 3) g.fillStyle(0xe6fbf2, 0.7 * a).fillRect(px, yy + 2, 2, 1);
      }
    }
    for (let i = 0; i < 22; i++) { const px = x + ((i * 37 + 11) % w), y = SEA_Y + 2 + ((i * 7) % 15); if (Math.sin(tt * 2.2 + i * 1.9) > 0.4) g.fillStyle(0xf6fff2, 0.8).fillRect(px, y, 2, 1); }
    const wash = Math.sin(tt * 0.6) * 2; // foam running up the sand
    for (let px = x; px < x + w - 60; px += 2) { const y = Math.round(SAND_Y + 1 + wash + Math.sin(px * 0.09) * 1.4); g.fillStyle(0xffffff, 0.85).fillRect(px, y, 2, 1); g.fillStyle(0x9fdccc, 0.4).fillRect(px, y - 2, 2, 2); }

    // Light from the window falling across the board, and foam dust turning in it.
    const l = this.light.clear();
    for (let b = 0; b < 3; b++) {
      const bx = WIN.x + 26 + b * 62, a = 0.05 + 0.012 * Math.sin(tt * 0.5 + b * 2);
      for (let y = 0; y < 100; y += 2) l.fillStyle(0xfff3cc, a * (1 - y / 100)).fillRect(Math.round(bx - y * 0.42), WIN.y + WIN.h + y, 40, 2);
    }
    this.dust = Math.max(0, this.dust - dt * 0.18);
    const n = this.still ? 0 : 14 + Math.round(this.dust * 32);
    for (let i = 0; i < n; i++) {
      const m = this.motes[i];
      m.x += (m.vx + Math.sin(t * 0.7 + m.ph) * 3) * dt; m.y += (Math.sin(t * 0.5 + m.ph) * 2.4 + m.vy * 0.4) * dt;
      if (m.y > 212 || m.x > 440) { m.x = 110 + Math.random() * 250; m.y = 100 + Math.random() * 40; }
      l.fillStyle(0xfff9e4, 0.35 + 0.3 * Math.sin(t * 1.3 + m.ph)).fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
    }
  }
}

// ---------- hand tools (drawn into a Graphics at the tool's working point)

export type Tool = 'sand' | 'brush' | 'detail' | 'polish';

export function drawTool(g: Phaser.GameObjects.Graphics, tool: Tool, x0: number, y0: number, color: number, down: boolean, tilt = 0): void {
  const x = Math.round(x0), y = Math.round(y0) - (down ? 0 : 3), ink = 0x1b1e30;
  const r = (dx: number, dy: number, w: number, h: number, c: number, a = 1) => g.fillStyle(c, a).fillRect(x + dx, y + dy, w, h);
  if (tool === 'sand') {
    if (!down) r(-11, 8, 24, 3, 0x10141c, 0.25);
    r(-13, -8, 26, 15, ink); r(-12, -7, 24, 9, 0xd99a54); r(-12, -7, 24, 2, 0xf6c986); r(-12, 0, 24, 2, 0xa86a36);
    r(-12, 2, 24, 4, 0x8c4a3a); for (let i = 0; i < 11; i++) r(-11 + i * 2 + (i % 2), 3 + (i % 3), 1, 1, 0xd08a70);
    r(-5, -5, 10, 3, 0xb87840); r(-5, -5, 10, 1, 0x8e5a2e);
  } else if (tool === 'polish') {
    const w = Math.round(tilt);
    g.fillStyle(ink).fillEllipse(x, y - 2, 34, 23); g.fillStyle(0xf7f0dc).fillEllipse(x, y - 3, 31, 20);
    g.fillStyle(0xdccfb4).fillEllipse(x + 2, y, 25, 12); g.fillStyle(0xfffdf2).fillEllipse(x - 3, y - 6, 19, 8);
    r(-9 + w, -6, 8, 1, 0xc3b493); r(0 + w, -2, 9, 1, 0xc3b493); r(-6, 2, 10, 1, 0xc3b493);
    r(11, 3, 3, 3, 0x7ad0c4); r(-14, -4, 3, 2, 0x7ad0c4);
  } else {
    // A flat brush held by the handle, bristles on the board.
    const big = tool === 'brush', h = big ? 13 : 7, bw = big ? 9 : 7;
    r(-bw / 2 - 1, -h - 1, bw + 2, h * 2 + 2, ink);
    r(-bw / 2, -h, bw, h * 2, 0xe8d3a0);
    r(-bw / 2, -h, down ? bw - 2 : 4, h * 2, color);
    for (let i = -h; i < h; i += 3) r(-bw / 2 + 1, i, bw - 2, 1, mixHex(color, 0x1c2250, 0.25));
    r(bw / 2 + 1, -h + 1, 5, h * 2 - 2, ink); r(bw / 2 + 1, -h + 2, 4, h * 2 - 4, 0xb9c4cc); r(bw / 2 + 1, -h + 2, 4, 2, 0xeef6f8);
    for (let i = 0; i < (big ? 30 : 24); i++) { const w = big ? 7 : 5, yy = Math.round(-w / 2 - i * 0.45); r(bw / 2 + 6 + i, yy - 1, 1, w + 2, ink); r(bw / 2 + 6 + i, yy, 1, w, i < 4 ? 0x8a5c30 : 0xd08a48); r(bw / 2 + 6 + i, yy, 1, 2, 0xf0b878); }
  }
}
