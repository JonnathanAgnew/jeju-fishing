// The Coastal Food Truck in 2D Lite: the night outside the serving window (coastal promenade, basalt seawall, sea and
// moon), and the stainless kitchen inside (window ledge, menu light box, cold rail, sauce corner, counter, cabinets and
// the oven's body). Static pixels are painted once into two textures, one behind the guests and one in front of them;
// the string lights, the moon's glitter and the oven's glass door are redrawn each frame from delta time.
//
// Only scenery lives here, so the scene can hand all of it to captureArt() and the 3D set can replace it. Rolls, crust
// bars, boards, Po'Boys and guests are drawn by the scene.
import Phaser from 'phaser';
import { SAUCES, SAUCE_COLORS } from '../../config/truckData';
import { bayer, css, ditherGradient, lerpRGB, rgb, silhouette } from '../art';
import { Px, hash } from '../hallabong/px';
import { LEDGE, OVEN, OVEN_GLASS, WINDOW } from './layout';

const W = 480, H = 270;
const NIGHT_KEY = 'truck-night';
const FRONT_KEY = 'truck-front';

const HORIZON = 62;
const SEAWALL_Y = 80;
const WALK_Y = 90;
const MOON = { x: 432, y: 32, r: 7 };
const LAMP_X = 318;
/** The wall under the window, the counter top and its front edge. */
const WALL_Y = LEDGE.y + LEDGE.h;
const COUNTER_Y = 140;
const COUNTER_FRONT = 178;
/** Gaps between the prep boards: the cold rail (left) and the sauce corner under the menu (right). */
export const COLD_RAIL = { x: 124, y: 144, w: 76, h: 32 };
const MENU = { x: 280, y: 121, w: 76, h: 18 };
const SAUCE_SHELF = { x: 280, y: 142 };
const KICK_Y = 254;
const LIGHTS_Y = WINDOW.y + 11;
const BULB_GAP = 20;
const BULB_COLORS = [0xffd27a, 0xff9a5a, 0x8ae8ff, 0xffe8b0, 0xff7aa0];

const mix = (a: number, b: number, t: number): number => { const c = lerpRGB(rgb(a), rgb(b), Math.max(0, Math.min(1, t))); return (c[0] << 16) | (c[1] << 8) | c[2]; };

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, a = 1) => { ctx.fillStyle = css(rgb(c), a); ctx.fillRect(x, y, w, h); };

/** String-light wire: it sags between hooks every 80 px. */
const wireY = (x: number) => Math.round(LIGHTS_Y + Math.sin((((x - WINDOW.x) % 80) / 80) * Math.PI) * 4);

// ---------- a 3x5 pixel font for the menu light box ----------
const GLYPHS: Record<string, number[]> = {
  P: [6, 5, 6, 4, 4], O: [2, 5, 5, 5, 2], "'": [2, 2, 0, 0, 0], B: [6, 5, 6, 5, 6], Y: [5, 5, 2, 2, 2], S: [3, 4, 2, 1, 6],
  H: [5, 5, 7, 5, 5], R: [6, 5, 6, 5, 5], I: [7, 2, 2, 2, 7], M: [5, 7, 7, 5, 5], $: [7, 6, 7, 3, 7], 2: [6, 1, 2, 4, 7],
  4: [5, 5, 7, 1, 1], F: [7, 4, 6, 4, 4], ' ': [0, 0, 0, 0, 0],
};
function pixelText(p: Px, x: number, y: number, s: string, c: number, glow: number): void {
  [...s].forEach((ch, i) => {
    const rows = GLYPHS[ch] ?? GLYPHS[' '];
    rows.forEach((bits, j) => {
      for (let k = 0; k < 3; k++) if (bits & (4 >> k)) {
        const px = x + i * 4 + k, py = y + j;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) p.set(px + dx, py + dy, glow, 0.25);
        p.set(px, py, c);
      }
    });
  });
}

// ---------- outside the window ----------
function paintNight(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  const rnd = mulberry(2407);
  ditherGradient(ctx, 0, 0, W, HORIZON, [0x050716, 0x0b1034, 0x1a1a4c, 0x3c2a68], 10);
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(rnd() * W), y = WINDOW.y + 20 + Math.floor(rnd() * (HORIZON - WINDOW.y - 26));
    rect(ctx, x, y, 1, 1, i % 9 === 0 ? 0xffe6a8 : 0xdfe8ff, 0.4 + rnd() * 0.5);
  }
  // Moon and its halo.
  for (let y = -16; y <= 16; y++) for (let x = -16; x <= 16; x++) {
    const d = Math.hypot(x, y);
    if (d > MOON.r + 1 && d < 16 && bayer(MOON.x + x, MOON.y + y) < 0.3 * (1 - (d - MOON.r) / 9)) rect(ctx, MOON.x + x, MOON.y + y, 1, 1, 0xbfc4ff, 0.35);
    if (d <= MOON.r) rect(ctx, MOON.x + x, MOON.y + y, 1, 1, d > MOON.r - 1.2 ? 0xf2e6c0 : x + y > 4 ? 0xf6ecd0 : 0xfff8e4);
  }
  // Seongsan Ilchulbong's flat-topped crater far across the water.
  silhouette(ctx, 40, 150, HORIZON, (x) => { const d = Math.abs(x - 92) / 50; return d > 1 ? 0 : d < 0.38 ? 11 - (Math.abs(x - 92) < 9 ? 1 : 0) : 11 * (1 - (d - 0.38) / 0.62) ** 1.3; }, css(rgb(0x171436)));
  // Sea, darkening toward the seawall, with faint swell lines.
  ditherGradient(ctx, 0, HORIZON, W, SEAWALL_Y - HORIZON, [0x22306a, 0x131e4a, 0x0a1232], 6);
  for (let y = HORIZON + 3; y < SEAWALL_Y - 1; y += 3) for (let x = 0; x < W; x++) if (bayer(x >> 1, y) < 0.1 && (x + y * 7) % 19 < 7) rect(ctx, x, y, 1, 1, 0x3c4c8a, 0.6);
  // Jeju basalt seawall: dark porous stones stacked dry, cool moonlight on their tops.
  rect(ctx, 0, SEAWALL_Y, W, WALK_Y - SEAWALL_Y, 0x16141c);
  for (let row = 0; row < 2; row++) for (let x = -(row * 7); x < W; x += 13 + ((x * 7) % 5)) {
    const y = SEAWALL_Y + 1 + row * 5, w = 11 + ((x * 3) % 4);
    rect(ctx, x + 1, y, w - 1, 4, 0x2a2632); rect(ctx, x + 1, y, w - 2, 1, 0x4a4660);
    for (let k = 0; k < 3; k++) rect(ctx, x + 2 + Math.floor(hash(x, k) * (w - 3)), y + 1 + Math.floor(hash(k, x) * 3), 1, 1, 0x0c0a12);
  }
  // The promenade the guests stand on, lit by the truck and one street lamp.
  ditherGradient(ctx, 0, WALK_Y, W, WALL_Y - WALK_Y, [0x3a3450, 0x4a4060, 0x5a4a5e], 5);
  for (let y = WALK_Y + 4; y < WALL_Y; y += 6) rect(ctx, 0, y, W, 1, 0x2a2440, 0.5);
  for (let y = WALK_Y; y < WALL_Y; y++) for (let x = LAMP_X - 50; x < LAMP_X + 50; x++) {
    const d = Math.hypot((x - LAMP_X) / 50, (y - 104) / 14);
    if (d < 1 && bayer(x, y) < (1 - d) * 0.6) rect(ctx, x, y, 1, 1, 0xffc878, 0.3);
  }
  // Street lamp.
  rect(ctx, LAMP_X - 1, 40, 3, WALK_Y + 6 - 40, 0x1c1a26); rect(ctx, LAMP_X - 1, 40, 1, WALK_Y + 6 - 40, 0x4a4660);
  rect(ctx, LAMP_X - 6, 36, 13, 4, 0x1c1a26); rect(ctx, LAMP_X - 4, 40, 9, 2, 0xffe2a0);
  for (let y = 42; y < 60; y++) for (let x = LAMP_X - 14; x <= LAMP_X + 14; x++) {
    const d = Math.abs(x - LAMP_X) / (2 + (y - 42) * 0.7);
    if (d < 1 && bayer(x, y) < (1 - d) * 0.35 * (1 - (y - 42) / 18)) rect(ctx, x, y, 1, 1, 0xffe2a0, 0.5);
  }
  // A Washingtonia palm by the seawall, leaning toward the sea.
  for (let y = 36; y < SEAWALL_Y + 2; y++) { const x = 170 + Math.round(Math.sin((y - 36) / 30) * 4); rect(ctx, x, y, 3, 1, y % 3 ? 0x1c1826 : 0x2a2434); }
  // Fronds arch out from the crown and droop, with leaflets hanging off each one.
  for (const [dx, lift, len] of [[-1, 0.5, 18], [1, 0.5, 18], [-1, -0.2, 13], [1, -0.2, 13], [-0.45, 1, 9], [0.5, 1, 10]] as const) {
    for (let k = 0; k < len; k++) {
      const x = Math.round(171 + dx * k), y = Math.round(35 - lift * k * 0.7 + (k * k) / 22);
      rect(ctx, x, y, 2, k < len * 0.6 ? 2 : 1, k % 4 === 0 ? 0x263042 : 0x161c28);
      if (k > 2 && k % 2 === 0) rect(ctx, x, y + 2, 1, 1 + Math.round(k / 6), 0x161c28);
    }
  }
  rect(ctx, 169, 33, 5, 4, 0x1c2230);
  // The awning's striped valance across the top of the window, seen from under it.
  for (let x = 0; x < W; x++) {
    const stripe = Math.floor(x / 10) % 2 === 0, c = stripe ? 0x2fa8a0 : 0xf2eadc, s = x % 10;
    const drop = 8 + (s === 0 || s === 9 ? 0 : s === 1 || s === 8 ? 1 : 2);
    rect(ctx, x, WINDOW.y, 1, drop, c);
    rect(ctx, x, WINDOW.y + drop - 1, 1, 1, mix(c, 0x10202a, 0.4));
    rect(ctx, x, WINDOW.y, 1, 1, mix(c, 0x000000, 0.35));
  }
  return cv;
}

// ---------- the kitchen ----------
function paintFront(): HTMLCanvasElement {
  const p = new Px(W, H);
  const steel = (y0: number, y1: number, top: number, bottom: number, streak = 0.06) => {
    for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
      const t = (y - y0) / Math.max(1, y1 - y0 - 1);
      const n = hash(Math.floor(x / 7) + y * 3, y) * streak;
      p.set(x, y, mix(mix(top, bottom, t + (bayer(x, y) - 0.5) * 0.15), 0xffffff, n));
    }
  };
  // Ceiling over the window, rivets, and the window's top trim.
  steel(0, WINDOW.y - 2, 0x2a323c, 0x353f4a, 0.03);
  for (let x = 8; x < W; x += 24) for (const y of [4, 10]) { p.set(x, y, 0x8a96a2); p.set(x + 1, y + 1, 0x141a20); }
  p.rect(0, WINDOW.y - 2, W, 1, 0xc8d4dc); p.rect(0, WINDOW.y - 1, W, 1, 0x6a7682);
  // Pillars either side of the window.
  for (const [x0, x1] of [[0, WINDOW.x], [WINDOW.x + WINDOW.w, W]]) {
    for (let y = WINDOW.y; y < LEDGE.y; y++) for (let x = x0; x < x1; x++) p.set(x, y, mix(0x2e3844, 0x4a5662, (x - x0) / (x1 - x0)));
  }
  p.rect(WINDOW.x - 1, WINDOW.y, 1, LEDGE.y - WINDOW.y, 0xb8c4cc); p.rect(WINDOW.x + WINDOW.w, WINDOW.y, 1, LEDGE.y - WINDOW.y, 0x7a8692);
  // The window ledge: a bright steel shelf with a rolled lip.
  steel(LEDGE.y, LEDGE.y + 4, 0xe4ecf0, 0xb4c0c8, 0.04);
  p.rect(0, LEDGE.y + 4, W, 1, 0xf6fbfd);
  steel(LEDGE.y + 5, WALL_Y, 0x8c98a4, 0x4e5862, 0.05);
  // Wall under the window: brushed panels with seams.
  steel(WALL_Y, COUNTER_Y, 0x4e5a66, 0x5e6a76, 0.08);
  for (const x of [120, 204, 276, 360]) { p.rect(x, WALL_Y, 1, COUNTER_Y - WALL_Y, 0x2a323a); p.rect(x + 1, WALL_Y, 1, COUNTER_Y - WALL_Y, 0x8a96a2, 0.6); }
  // Menu light box between the second and third boards.
  p.rect(MENU.x - 1, MENU.y - 1, MENU.w + 2, MENU.h + 2, 0x10141a);
  p.rect(MENU.x, MENU.y, MENU.w, MENU.h, 0x1a1c26);
  for (let x = MENU.x; x < MENU.x + MENU.w; x++) if (bayer(x, MENU.y) < 0.3) p.set(x, MENU.y + MENU.h - 1, 0x2a2c3a);
  pixelText(p, MENU.x + 10, MENU.y + 3, "PO'BOYS", 0xffd84a, 0xffb020);
  pixelText(p, MENU.x + 10, MENU.y + 10, 'SHRIMP $24', 0x8ae8ff, 0x2a9ac0);
  p.rect(MENU.x + 3, MENU.y + 4, 3, 3, 0xff7a5a); p.set(MENU.x + 6, MENU.y + 5, 0xff7a5a); // a little fish logo
  // Counter top: darker toward the wall, a bright edge toward you.
  steel(COUNTER_Y, COUNTER_FRONT, 0x66727e, 0xa2aeb8, 0.09);
  p.rect(0, COUNTER_Y, W, 1, 0x2a323a);
  p.rect(0, COUNTER_FRONT, W, 2, 0xe8f0f4); p.rect(0, COUNTER_FRONT + 2, W, 2, 0x56606a);
  // Cold rail: a steel well of crushed ice that the filling waits on.
  const r = COLD_RAIL;
  p.rect(r.x, r.y, r.w, r.h, 0x262e36); p.rect(r.x, r.y, r.w, 1, 0x141a20); p.rect(r.x, r.y + r.h - 1, r.w, 1, 0xc8d4dc);
  // Crushed ice in chunks a few pixels across, each lit along its top edge.
  for (let y = r.y + 3; y < r.y + r.h - 3; y++) for (let x = r.x + 3; x < r.x + r.w - 3; x++) {
    const row = Math.floor((y - r.y) / 3), cx = Math.floor((x + row * 2) / 4), n = hash(cx, row);
    const top = (y - r.y) % 3 === 0, left = (x + row * 2) % 4 === 0;
    p.set(x, y, top ? 0xf4fbff : left ? 0x8cb4d4 : n > 0.6 ? 0xd8eefa : n > 0.25 ? 0xc0e0f4 : 0xa8cfe8);
  }
  p.rect(r.x + 3, r.y + 3, r.w - 6, 1, 0x5a7a96);
  // Sauce corner: the four sauces in squeeze bottles, the garnishes in little pans.
  SAUCES.forEach((s, i) => {
    const x = SAUCE_SHELF.x + 6 + i * 18, y = SAUCE_SHELF.y + 2;
    p.rect(x - 1, y + 3, 10, 18, 0x141a20);
    p.rect(x, y + 4, 8, 16, SAUCE_COLORS[s]); p.rect(x + 1, y + 5, 1, 13, 0xffffff, 0.5); p.rect(x + 6, y + 5, 1, 14, 0x000000, 0.2);
    p.rect(x + 1, y + 1, 6, 3, 0xe0e4e8); p.rect(x + 3, y - 2, 2, 3, 0xe0e4e8);
  });
  [[0xc8e0a0, 0xf4f0dc], [0x6a9a3a, 0xa8c870], [0x3e7a4a, 0x6aa86a]].forEach(([a, b], i) => {
    const x = SAUCE_SHELF.x + 4 + i * 24, y = COUNTER_FRONT - 12;
    p.rect(x, y, 22, 10, 0x2a323a); p.rect(x + 1, y + 1, 20, 7, 0xb4c0c8);
    for (let k = 0; k < 30; k++) p.set(x + 2 + Math.floor(hash(k, i) * 18), y + 2 + Math.floor(hash(i, k) * 5), k % 3 ? a : b);
  });
  // Cabinets under the counter, and a diamond-plate kick plate.
  steel(COUNTER_FRONT + 4, KICK_Y, 0x4a5662, 0x3a444e, 0.05);
  for (let x = 0; x < W; x += 60) {
    p.rect(x, COUNTER_FRONT + 6, 1, KICK_Y - COUNTER_FRONT - 8, 0x262e36);
    p.rect(x + 30, COUNTER_FRONT + 12, 2, 10, 0xc8d4dc);
  }
  steel(KICK_Y, H, 0x4c5660, 0x3a424a, 0.02);
  for (let y = KICK_Y + 2; y < H; y += 4) for (let x = (y >> 2) % 2 ? 0 : 4; x < W; x += 8) { p.rect(x, y, 3, 1, 0x8a96a2); p.set(x + 1, y + 1, 0x262e36); }
  p.rect(0, KICK_Y, W, 1, 0x1c2228);
  paintOvenBody(p);
  return p.canvas();
}

/** The oven set under the counter: control strip, door frame and the dark cavity behind the glass. */
function paintOvenBody(p: Px): void {
  const o = OVEN, g = OVEN_GLASS;
  p.rect(o.x - 2, o.y - 1, o.w + 4, o.h + 3, 0x10141a);
  for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) p.set(x, y, mix(0x3c4652, 0x262e38, (y - o.y) / o.h));
  // Control strip: two dials, a thermostat and the power lamp.
  p.rect(o.x + 2, o.y + 2, o.w - 4, 9, 0x1c2228); p.rect(o.x + 2, o.y + 2, o.w - 4, 1, 0x56626e);
  for (const x of [o.x + 12, o.x + 26]) { p.ellipse(x, o.y + 6.5, 3.2, 3.2, 0xb8c4cc); p.ellipse(x - 0.5, o.y + 6, 1.6, 1.6, 0xeef4f8); p.rect(x, o.y + 3, 1, 3, 0x1c2228); }
  for (let k = 0; k < 9; k++) p.rect(o.x + 40 + k * 6, o.y + 5, 4, 3, k < 6 ? 0x2a3440 : 0x3a2820);
  p.rect(o.x + o.w - 12, o.y + 5, 4, 3, 0xff8a2a);
  // The cavity: dark enamel, two rack rails, a heating element along the top.
  for (let y = g.y; y < g.y + g.h; y++) for (let x = g.x; x < g.x + g.w; x++) {
    const far = Math.hypot((x - (g.x + g.w / 2)) / (g.w / 2), (y - (g.y + g.h / 2)) / (g.h / 2));
    p.set(x, y, mix(0x3a2620, 0x140c0a, Math.min(1, far * 0.8 + (bayer(x, y) - 0.5) * 0.2)));
  }
  p.rect(g.x + 2, g.y + 2, g.w - 4, 1, 0x4a2a20);
  for (const ry of o.rackY) {
    p.rect(g.x + 1, ry + 6, g.w - 2, 1, 0x9aa4ac); p.rect(g.x + 1, ry + 7, g.w - 2, 1, 0x2a1a14);
    for (let x = g.x + 3; x < g.x + g.w - 2; x += 6) p.rect(x, ry + 4, 1, 2, 0x6a7078);
  }
}

/** The 2D Lite truck. Built inside the scene's scenery() so the 3D set can take over all of it. */
export class TruckArt {
  private fx: Phaser.GameObjects.Graphics;
  private door: Phaser.GameObjects.Graphics;
  private t = 0;

  constructor(scene: Phaser.Scene) {
    if (!scene.textures.exists(NIGHT_KEY)) scene.textures.addCanvas(NIGHT_KEY, paintNight());
    if (!scene.textures.exists(FRONT_KEY)) scene.textures.addCanvas(FRONT_KEY, paintFront());
    scene.add.image(0, 0, NIGHT_KEY).setOrigin(0).setDepth(-20);
    this.fx = scene.add.graphics().setDepth(-10);
    scene.add.image(0, 0, FRONT_KEY).setOrigin(0).setDepth(4);
    this.door = scene.add.graphics().setDepth(7);
  }

  /** Lights and water move with dt; the door follows the oven. `glow` is how hot the oven looks, 0-1. */
  update(dt: number, oven: { open: boolean; glow: number }): void {
    this.t += dt;
    this.drawFx();
    this.drawDoor(oven.open, oven.glow);
  }

  private drawFx(): void {
    const g = this.fx.clear(), t = this.t;
    // The moon's path on the water.
    for (let k = 0; k < 9; k++) {
      const y = HORIZON + 2 + k * 2, w = 3 + Math.round(Math.sin(t * 2.4 + k * 1.7) * 2 + k * 0.6);
      const x = MOON.x - w / 2 + Math.round(Math.sin(t * 1.3 + k) * 2);
      g.fillStyle(0xfff2c8, 0.35 + 0.3 * Math.sin(t * 3 + k * 2) ** 2).fillRect(Math.round(x), y, w, 1);
    }
    // String lights under the awning.
    g.lineStyle(1, 0x141018, 0.9).beginPath();
    g.moveTo(WINDOW.x, wireY(WINDOW.x));
    for (let x = WINDOW.x; x <= WINDOW.x + WINDOW.w; x += 4) g.lineTo(x, wireY(x));
    g.strokePath();
    for (let x = WINDOW.x + 8, k = 0; x < WINDOW.x + WINDOW.w; x += BULB_GAP, k++) {
      const y = wireY(x) + 2, c = BULB_COLORS[k % BULB_COLORS.length];
      const a = 0.75 + 0.25 * Math.sin(t * 2 + k * 1.9);
      g.fillStyle(c, 0.14 * a).fillCircle(x, y + 1, 5);
      g.fillStyle(c, 0.28 * a).fillCircle(x, y + 1, 3);
      g.fillStyle(0x141018).fillRect(x - 1, y - 1, 2, 1);
      g.fillStyle(c, a).fillRect(x - 1, y, 2, 3);
      g.fillStyle(0xffffff, 0.8 * a).fillRect(x - 1, y, 1, 1);
    }
  }

  private drawDoor(open: boolean, glow: number): void {
    const g = this.door.clear(), o = OVEN_GLASS;
    const element = mix(0x3a1a12, 0xff6a20, glow);
    if (open) {
      // The light inside is on and the door has dropped onto its hinge.
      g.fillStyle(0xffc070, 0.06 + glow * 0.1).fillRect(o.x, o.y, o.w, o.h);
      g.fillStyle(element).fillRect(o.x + 4, o.y + 2, o.w - 8, 1);
      const top = o.y + o.h + 4, bottom = top + 9;
      g.fillStyle(0x10141a).fillPoints([{ x: o.x - 6, y: top - 1 }, { x: o.x + o.w + 6, y: top - 1 }, { x: o.x + o.w + 12, y: bottom + 1 }, { x: o.x - 12, y: bottom + 1 }], true);
      g.fillStyle(0x4a5662).fillPoints([{ x: o.x - 5, y: top }, { x: o.x + o.w + 5, y: top }, { x: o.x + o.w + 10, y: bottom }, { x: o.x - 10, y: bottom }], true);
      g.fillStyle(0x2a1a14, 0.85).fillRect(o.x + 2, top + 2, o.w - 4, 4);
      g.fillStyle(0xd4dee4).fillRect(o.x + 8, bottom - 1, o.w - 16, 2);
      return;
    }
    // Smoked glass: you see the glow and shapes, never the crust.
    g.fillStyle(0x1a0a06, 0.8).fillRect(o.x, o.y, o.w, o.h);
    const flicker = glow > 0 ? 0.04 * Math.sin(this.t * 9) + 0.03 * Math.sin(this.t * 23) : 0;
    g.fillStyle(0xff7a24, Math.max(0, 0.08 + glow * 0.34 + flicker)).fillRect(o.x, o.y, o.w, o.h);
    g.fillStyle(0xffb050, Math.max(0, glow * 0.16 + flicker)).fillRect(o.x + 10, o.y + 8, o.w - 20, o.h - 16);
    g.fillStyle(element).fillRect(o.x + 4, o.y + 2, o.w - 8, 1);
    for (const [x, w] of [[14, 6], [24, 3], [70, 5]]) g.fillStyle(0xffffff, 0.07).fillPoints([{ x: o.x + x, y: o.y }, { x: o.x + x + w, y: o.y }, { x: o.x + x + w - 14, y: o.y + o.h }, { x: o.x + x - 14, y: o.y + o.h }], true);
    // Door frame and handle.
    g.fillStyle(0x56626e).fillRect(o.x - 4, o.y - 3, o.w + 8, 3).fillRect(o.x - 4, o.y + o.h, o.w + 8, 3).fillRect(o.x - 4, o.y, 4, o.h).fillRect(o.x + o.w, o.y, 4, o.h);
    g.fillStyle(0x8a96a2).fillRect(o.x - 4, o.y - 3, o.w + 8, 1);
    g.fillStyle(0x10141a).fillRect(o.x + 8, o.y + o.h + 5, o.w - 16, 4);
    g.fillStyle(0xd4dee4).fillRect(o.x + 8, o.y + o.h + 4, o.w - 16, 3);
    g.fillStyle(0xffffff, 0.8).fillRect(o.x + 8, o.y + o.h + 4, o.w - 16, 1);
  }
}
