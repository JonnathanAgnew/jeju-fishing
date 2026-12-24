// The crab-pot backdrop: a misty Jeju dawn cut open at the waterline. Above, pale sky, Seongsan in
// the haze and a working pier; below, green water down to a stepped seabed of sand, basalt and
// eelgrass. Static art is painted once into two textures; the live bits (surface, swell, grass, mist,
// sun shafts) are drawn per frame by DawnSea.
import Phaser from 'phaser';
import { bayer, ditherGradient, lerpRGB, rgb, type RGB } from '../art';

export const W = 480, H = 270;
export const HORIZON = 86;
export const SEA = 104; // waterline of the cutaway
export const DECK_Y = 80; // back edge of the deck; its top surface runs to DECK_FRONT
export const DECK_FRONT = 94;
export const DECK_END = 206;
export const BOOM_Y = 28;
/** Where each pot soaks: x, and the y its base rests on. */
export const POT_SPOTS = [{ x: 240, y: 204 }, { x: 308, y: 220 }, { x: 376, y: 236 }];

/** Eelgrass clumps [x, blades], basalt cobbles [x, half width, height] and the pier's posts. */
export const GRASS = [[6, 9], [54, 10], [84, 7], [128, 12], [148, 8], [174, 9], [202, 10], [274, 11], [284, 8], [342, 12], [352, 7], [404, 9], [418, 12], [436, 10], [462, 12]];
export const COBBLES = [[210, 9, 7], [221, 5, 4], [269, 8, 9], [277, 12, 7], [339, 9, 10], [348, 13, 7], [410, 11, 12], [424, 16, 9], [444, 10, 6], [180, 8, 5], [92, 12, 8], [36, 14, 9]];
export const POSTS = [18, 66, 112, 158, 196];

const SUN_X = 344, SUN_Y = 74;

/** Seabed surface height: three sandy steps down to the right, so each pot soaks deeper. */
export function seabedY(x: number): number {
  const s = (a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return 201 + s(262, 284) * 16 + s(330, 352) * 16 + s(404, 470) * 6 - s(150, 40) * 10 + Math.sin(x * 0.07) * 1.2 + Math.sin(x * 0.19) * 0.7;
}

class Px {
  img: ImageData;
  constructor(private ctx: CanvasRenderingContext2D) { this.img = ctx.getImageData(0, 0, W, H); }
  set(x: number, y: number, c: number, a = 1): void {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4, d = this.img.data;
    const v: RGB = a >= 1 ? rgb(c) : lerpRGB([d[i], d[i + 1], d[i + 2]], rgb(c), a);
    d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = 255;
  }
  rect(x: number, y: number, w: number, h: number, c: number, a = 1): void { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a); }
  flush(): void { this.ctx.putImageData(this.img, 0, 0); }
}

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

function paintSea(ctx: CanvasRenderingContext2D): void {
  ditherGradient(ctx, 0, 0, W, HORIZON, [0x7f98b0, 0x9fb1c0, 0xc3c8cc, 0xe6d8c8, 0xf9ecca], 11);
  ditherGradient(ctx, 0, HORIZON, W, SEA - HORIZON, [0xe8e4cc, 0xb4cdc4, 0x8dbab4], 6);
  ditherGradient(ctx, 0, SEA, W, H - SEA, [0x8cc9b2, 0x5fb0a2, 0x3d9092, 0x2a7180, 0x1f566a, 0x173f55], 18);
  const p = new Px(ctx);

  // A low white sun dissolving into the haze.
  for (let y = SUN_Y - 34; y < HORIZON; y++) for (let x = SUN_X - 40; x <= SUN_X + 40; x++) {
    const d = Math.hypot(x - SUN_X, y - SUN_Y);
    if (d < 9.5) p.set(x, y, 0xfffdf0);
    else if (d < 36 && bayer(x, y) > (d - 8) / 28) p.set(x, y, 0xfff6d6, 0.7);
  }
  // Hallasan far off, then Seongsan's crown, each bedded in a bank of mist.
  const ridge = (from: number, to: number, hgt: (x: number) => number, body: number, rim: number) => {
    for (let x = from; x < to; x++) {
      const k = Math.round(hgt(x));
      for (let i = 0; i < k; i++) {
        const y = HORIZON - 1 - i;
        if (i < 9 && bayer(x, y) > i / 9 + 0.12) continue; // foot dissolves in mist
        p.set(x, y, i === k - 1 ? rim : body);
      }
    }
  };
  ridge(150, 480, (x) => 27 * Math.max(0, 1 - Math.pow(Math.abs(x - 268) / 175, 1.3)), 0xaebcc6, 0xc9d1d3);
  ridge(392, 478, (x) => { const d = Math.abs(x - 436); return d < 15 ? 23 + (d > 11 ? 1.5 : 0) - (d < 9 ? 1 : 0) : Math.max(0, 22 - (d - 15) * 1.05); }, 0x8499a6, 0xb2bfc2);
  // Three basalt stacks near the shore, darker because nearer.
  for (const [cx, hw, hh] of [[222, 4, 13], [231, 5, 20], [241, 3, 9]]) for (let x = cx - hw; x <= cx + hw; x++) {
    const k = hh - Math.abs(((x - cx + hw) % 3) - 1) * 2 - Math.round((Math.abs(x - cx) / hw) * 4);
    for (let i = 0; i < k; i++) { const y = HORIZON - 1 - i; if (i < 5 && bayer(x, y) > i / 5 + 0.3) continue; p.set(x, y, (x - cx + hw) % 3 === 0 ? 0x596e7c : 0x6f8490); }
  }
  // Mist banks lying on the water, feathered with dither.
  for (const [my, mx, mw] of [[80, 330, 190], [76, 190, 130], [83, 230, 260]]) for (let x = mx - mw / 2; x < mx + mw / 2; x++) for (let j = 0; j < 4; j++) {
    const e = (1 - Math.abs(x - mx) / (mw / 2)) * 1.6 - (j === 0 || j === 3 ? 0.45 : 0);
    if (bayer(x, my + j) < e) p.set(x, my + j, 0xf3ecd8, 0.75);
  }
  // Sun path and ripples on the surface strip.
  for (let y = HORIZON; y < SEA; y++) for (let x = 0; x < W; x++) {
    const spread = 5 + (y - HORIZON) * 1.6;
    if (Math.abs(x - SUN_X) < spread && bayer(x, y) > 0.55 && y % 2 === 0) p.set(x, y, 0xfff8dc);
    else if (y % 3 === 1 && hash(Math.floor(x / 7), y) > 0.8) p.set(x, y, 0x7aaaa8, 0.7);
  }

  // Underwater: hazy basalt shoulders in the distance, two depths of them.
  for (const [amp, base, col, seed] of [[26, 176, 0x3b8789, 0.021], [22, 202, 0x276a78, 0.034]] as const) for (let x = 0; x < W; x++) {
    const top = Math.round(base - amp * (0.5 + 0.5 * Math.sin(x * seed + amp)) - 5 * Math.sin(x * seed * 3.7) - (Math.floor(x / 5) % 3) * 2);
    for (let y = top; y < H; y++) if (y > top + 7 || bayer(x, y) < (y - top + 1) / 7) p.set(x, y, col, 0.55);
  }
  // Pilings carry on down to the bottom, tinted by the water and furred with weed.
  for (const px of POSTS) for (let y = SEA; y < seabedY(px) + 3; y++) {
    const d = (y - SEA) / 110;
    for (let k = 0; k < 6; k++) {
      const c = lerpRGB(rgb(k === 0 ? 0x86a08a : k < 4 ? 0x4c6c66 : 0x2f4c50), rgb(0x1f5264), Math.min(0.85, d * 0.9));
      p.set(px + k, y, (c[0] << 16) | (c[1] << 8) | c[2]);
    }
    if (hash(px, y) > 0.72) p.set(px - 1 + (y % 2) * 7, y, 0x4f8a62, 0.8 - d * 0.5);
    if (y < SEA + 26 && hash(y, px) > 0.6) p.set(px + 1 + Math.floor(hash(y, 3) * 4), y, 0xc8d8c0, 0.7); // barnacles
  }
  // Seabed: pale sand on the steps, ripples, basalt cobbles, a few shells.
  for (let x = 0; x < W; x++) {
    const top = Math.round(seabedY(x));
    const slope = seabedY(x + 2) - seabedY(x - 2);
    for (let y = top; y < H; y++) {
      const k = y - top;
      let c = k === 0 ? 0xf0e2ac : k < 3 ? 0xcfc08c : k < 9 ? 0xa5a27e : 0x6f8270;
      if (k >= 3 && k < 9 && bayer(x, y) < (k - 3) / 9) c = 0x6f8270;
      if (k >= 9 && bayer(x, y) < (k - 9) / 30) c = 0x3a5a5a;
      if (k > 2 && k < 26 && (k + Math.round(Math.sin(x * 0.12 + k) * 1.4)) % 6 === 0 && hash(Math.floor(x / 9), k) > 0.35) c = k < 9 ? 0xa39e7c : 0x708272;
      if (slope > 1.2 && k < 14) c = k === 0 ? 0x6e7f7a : (x + y) % 5 === 0 ? 0x24383f : 0x3b5358; // rock lip of each step
      p.set(x, y, c, 1);
      p.set(x, y, 0x1f5a6c, 0.18 + Math.max(0, x - 200) / 1600);
    }
  }
  const rock = (cx: number, cy: number, rw: number, rh: number) => {
    for (let y = -rh; y <= 2; y++) for (let x = -rw; x <= rw; x++) {
      const lump = 1 + 0.12 * Math.sin(x * 1.7 + cx) + 0.1 * Math.cos(y * 2 + cx);
      if ((x / rw) ** 2 + (y / rh) ** 2 > lump) continue;
      const lit = -x / rw - y / rh;
      const pore = hash(cx + x, cy + y) > 0.88;
      p.set(cx + x, cy + y, pore ? 0x14262e : lit > 0.95 ? 0x7f9a98 : lit > 0.35 ? 0x4b666b : lit > -0.3 ? 0x334b54 : 0x1f343e);
    }
  };
  for (const [x, rw, rh] of COBBLES) rock(x, Math.round(seabedY(x)) + 2, rw, rh);
  // Orange starfish and shells.
  for (const [x, y] of [[258, 214], [325, 233]]) { p.rect(x - 2, y, 5, 1, 0xe08050); p.rect(x, y - 2, 1, 5, 0xe08050); p.set(x - 1, y + 1, 0xe08050); p.set(x + 1, y + 1, 0xe08050); p.set(x, y, 0xffc890); }
  for (const [x, y] of [[226, 211], [292, 227], [362, 243], [300, 246], [396, 250]]) { p.rect(x, y, 3, 1, 0xf0e4c8, 0.9); p.set(x + 1, y - 1, 0xfff6e0, 0.9); p.set(x + 1, y + 1, 0x7a7460); }
  p.flush();
}

/** The winch's riveted mast and boom, which the trolley rides. Stays 2D in both modes. */
function paintDavit(ctx: CanvasRenderingContext2D): void {
  const r = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const steel = (x: number, y: number, w: number, h: number, vertical: boolean) => {
    r(x - 1, y - 1, w + 2, h + 2, '#141020'); r(x, y, w, h, '#c06a34');
    if (vertical) { r(x + w - 2, y, 1, h, '#f2b070'); r(x, y, 1, h, '#7e3c2c'); } else { r(x, y, w, 1, '#f2b070'); r(x, y + h - 1, w, 1, '#7e3c2c'); }
  };
  for (let i = 0; i < 26; i++) { r(76 + i, BOOM_Y + 30 - i, 4, 1, '#141020'); r(77 + i, BOOM_Y + 30 - i, 2, 1, '#a85a30'); }
  steel(72, BOOM_Y - 5, 6, DECK_Y - BOOM_Y + 7, true);
  steel(68, DECK_Y - 1, 14, 3, false);
  steel(64, BOOM_Y, 340, 4, false);
  for (let x = 90; x < 400; x += 22) r(x, BOOM_Y + 1, 1, 1, '#7e3c2c');
  r(402, BOOM_Y - 2, 3, 8, '#141020'); r(403, BOOM_Y - 1, 1, 6, '#f2b070');
}

/** Deck and posts, over the live water. Transparent elsewhere. */
function paintPier(ctx: CanvasRenderingContext2D): void {
  const r = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  // Posts between the deck and the water, lit from the sun on the right.
  for (const px of POSTS) {
    r(px, DECK_FRONT, 6, SEA - DECK_FRONT + 3, '#5a4a44'); r(px + 4, DECK_FRONT, 1, SEA - DECK_FRONT + 3, '#a08a76'); r(px, DECK_FRONT, 1, SEA - DECK_FRONT + 3, '#2c2630');
    r(px + 5, DECK_FRONT, 1, SEA - DECK_FRONT + 3, '#2c2630'); r(px, SEA - 2, 6, 4, '#3a4a44');
  }
  // Deck top: silvered, dew-damp boards running left to right in soft perspective.
  const boards = ['#a89a8a', '#9c8d7e', '#ab9c8a', '#94867a'];
  const edges = [DECK_Y, 83, 86, 90, DECK_FRONT];
  for (let b = 0; b < 4; b++) {
    r(0, edges[b], DECK_END, edges[b + 1] - edges[b], boards[b]);
    r(0, edges[b], DECK_END, 1, b ? '#74675f' : '#d9cfba');
    for (let x = 22 + b * 17; x < DECK_END; x += 58) { r(x, edges[b] + 1, 1, edges[b + 1] - edges[b] - 1, '#675b56'); r(x + 3, edges[b] + 1, 1, 1, '#5a4a44'); }
    for (let i = 0; i < 16; i++) r(Math.floor(hash(i, b) * 196), edges[b] + 1 + Math.floor(hash(b, i) * 2), 4 + Math.floor(hash(i, 9) * 9), 1, i % 3 ? 'rgba(232,224,204,0.35)' : 'rgba(80,66,62,0.35)');
  }
  // Front beam.
  r(0, DECK_FRONT, DECK_END, 5, '#64534c'); r(0, DECK_FRONT, DECK_END, 1, '#c4b49c'); r(0, DECK_FRONT + 4, DECK_END, 1, '#2c2630');
  for (let x = 14; x < DECK_END; x += 46) r(x, DECK_FRONT + 2, 2, 1, '#c4b49c');
  r(DECK_END - 1, DECK_Y, 1, DECK_FRONT - DECK_Y + 5, '#2c2630'); r(DECK_END - 2, DECK_Y + 1, 1, DECK_FRONT - DECK_Y + 3, '#d9cfba');
}

const cv = (scene: Phaser.Scene, key: string, paint: (c: CanvasRenderingContext2D) => void) => {
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, W, H)!;
  paint(tex.getContext());
  tex.refresh();
  return key;
};

interface Blade { x: number; y: number; h: number; ph: number; c: number; tip: number; }

/** The live water: surface line and swell, sun shafts, eelgrass, drifting mist, a passing school. */
export class DawnSea {
  /** Crest x and height of the travelling swell (0 height = calm). */
  swellX = 0;
  swellAmp = 0;
  /** What the 3D set replaces. The surface line, front grass and winch stay. */
  readonly scenery: Phaser.GameObjects.GameObject[];
  private shafts: Phaser.GameObjects.Graphics;
  private grassBack: Phaser.GameObjects.Graphics;
  private grassFront: Phaser.GameObjects.Graphics;
  private surface: Phaser.GameObjects.Graphics;
  private mist: Phaser.GameObjects.Graphics;
  private blades: { back: Blade[]; front: Blade[] } = { back: [], front: [] };

  constructor(scene: Phaser.Scene) {
    // A slightly larger copy behind fills the edges while the camera shakes.
    const far = scene.add.image(-6, -4, cv(scene, 'trap-dawn', paintSea)).setOrigin(0).setDepth(-1).setDisplaySize(W + 12, H + 8);
    const near = scene.add.image(0, 0, 'trap-dawn').setOrigin(0).setDepth(0);
    this.shafts = scene.add.graphics().setDepth(1);
    this.grassBack = scene.add.graphics().setDepth(2);
    this.grassFront = scene.add.graphics().setDepth(14);
    this.surface = scene.add.graphics().setDepth(16);
    const deck = scene.add.image(0, 0, cv(scene, 'trap-pier', paintPier)).setOrigin(0).setDepth(20);
    scene.add.image(0, 0, cv(scene, 'trap-davit', paintDavit)).setOrigin(0).setDepth(20);
    this.mist = scene.add.graphics().setDepth(18);
    this.scenery = [far, near, deck, this.shafts, this.grassBack, this.mist];
    // Eelgrass grows in clumps between the pots, thickest on the steps.
    GRASS.forEach(([cx, n], ci) => {
      for (let i = 0; i < n; i++) {
        const x = Math.round(cx + (hash(ci, i) - 0.5) * 22);
        const front = i % 3 === 0;
        const b: Blade = { x, y: Math.round(seabedY(x)) + (front ? 5 : 1), h: 13 + Math.floor(hash(i, ci) * 20), ph: hash(x, i) * 6, c: front ? 0x3f8a5c : i % 2 ? 0x2d7058 : 0x357c60, tip: front ? 0xa9d27a : 0x6fae72 };
        (front ? this.blades.front : this.blades.back).push(b);
      }
    });
  }

  /** Surface height at x: small chop plus the travelling swell. */
  surfaceY(x: number, t: number): number {
    const chop = Math.sin(x * 0.06 + t * 1.3) * 0.9 + Math.sin(x * 0.17 - t * 2) * 0.5;
    const d = (x - this.swellX) / 30;
    return SEA + chop - this.swellAmp * Math.exp(-d * d);
  }

  private drawBlades(g: Phaser.GameObjects.Graphics, list: Blade[], t: number): void {
    g.clear();
    for (const b of list) {
      const push = this.swellAmp * 0.5 * Math.exp(-(((b.x - this.swellX) / 60) ** 2));
      for (let k = 0; k < b.h; k += 2) {
        const f = k / b.h;
        const dx = Math.sin(t * 0.9 + b.ph + f * 2.2) * f * f * 4 - push * f;
        g.fillStyle(f > 0.78 ? b.tip : b.c, 1).fillRect(Math.round(b.x + dx), b.y - k - 2, f < 0.6 ? 2 : 1, 2);
      }
    }
  }

  update(t: number): void {
    // Slanting shafts of low sun, slowly breathing.
    const s = this.shafts.clear();
    for (let i = 0; i < 5; i++) {
      const x = 214 + i * 56 + Math.sin(t * 0.13 + i * 2) * 8;
      const glow = 0.075 + 0.03 * Math.sin(t * 0.5 + i * 1.7);
      const len = 96 + (i % 3) * 20;
      for (let y = 0; y < len; y += 2) s.fillStyle(0xfff4c8, glow * (1 - y / len)).fillRect(Math.round(x - y * 0.5), SEA + y, 14 + (i % 2) * 8, 2);
    }
    // A far school of fry crossing the gap.
    const fx = ((t * 9) % 620) - 70;
    for (let i = 0; i < 11; i++) {
      const x = fx + (i % 4) * 9 + Math.floor(i / 4) * 5, y = 146 + Math.floor(i / 4) * 6 + Math.sin(t * 1.4 + i) * 1.5;
      s.fillStyle(0xcfeedd, 0.45).fillRect(Math.round(x), Math.round(y), 4, 1).fillRect(Math.round(x) - 2, Math.round(y) + (Math.floor(t * 6 + i) % 2 ? -1 : 1), 1, 1);
    }
    this.drawBlades(this.grassBack, this.blades.back, t);
    this.drawBlades(this.grassFront, this.blades.front, t);

    const w = this.surface.clear();
    for (let x = 0; x < W; x += 2) {
      const y = Math.round(this.surfaceY(x, t));
      if (y < SEA + 1) w.fillStyle(0x8cc9b2, 1).fillRect(x, y, 2, SEA + 2 - y);
      w.fillStyle(0xf6fbe6, 1).fillRect(x, y, 2, 1);
      w.fillStyle(0xb9e4cd, 0.8).fillRect(x, y + 1, 2, 1);
      if (y < SEA - 3 && (x + Math.floor(t * 20)) % 6 < 3) w.fillStyle(0xffffff, 0.9).fillRect(x, y + 2, 2, 1);
    }
    // Low mist sliding over the water and round the posts.
    const m = this.mist.clear();
    for (let i = 0; i < 6; i++) {
      const x = ((i * 113 + t * (3 + i * 0.7)) % (W + 160)) - 130, y = 89 + (i * 5) % 11, len = 70 + (i * 29) % 60;
      m.fillStyle(0xf6f0e0, 0.22).fillRect(Math.round(x), y, len, 2);
      m.fillStyle(0xf6f0e0, 0.14).fillRect(Math.round(x) + 9, y - 2, len - 26, 2).fillRect(Math.round(x) + 16, y + 2, len - 24, 2);
    }
  }
}
