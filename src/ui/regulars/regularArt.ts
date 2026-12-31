// The six regulars in pixels: standing guests, busts, Polaroids and keepsakes.
import type Phaser from 'phaser';
import type { RegularId } from '../../config/regularsData';
import { css, ditherGradient, fromRows, rgb } from '../art';

/** Each regular's own color, on their pins, magnets and frames. */
export const REGULAR_COLORS: Record<RegularId, number> = {
  moon: 0x3f74c4, bora: 0x2fc4b8, baek: 0xc04a70, haneul: 0x9a78e0, sora: 0xf08a3c, elder: 0x58b068,
};
const INK = 0x141020;

type Pal = Record<string, number>;
/** Every sprite's feet are centred and on the last row, like the plain guests from BootScene. */
export const REGULAR_ROWS: Record<RegularId, { rows: string[]; pal: Pal }> = {
  moon: {
    rows: [
      '..kkkkkkk..', '.kWWWWWWWk.', 'kWWWWWWWWwk', '.kNNNGNNNk.', 'knnnnnnnnnk', '.kSeSSSeSk.', '.kSSSsSSSk.', '.kBBBBBBBk.', '.kBBBmBBBk.',
      '..kBBBBBk..', '.kNbBBBbNk.', 'kNNNbBbNNNk', 'kNkGNNNGkNk', 'kNkNNNNNkNk', 'kSkGNNNGkSk', '.k.NNNNN.k.', '..kPPPPPk..', '..kPPkPPk..', '..kPPkPPk..', '..kkk.kkk..',
    ],
    pal: { k: INK, W: 0xf6f4ea, w: 0xc8ccd8, N: 0x2c4a86, n: 0x141c38, G: 0xffd04a, S: 0xe0a878, s: 0xc07a50, e: INK, m: 0x9a4a40, B: 0xf4f4f0, b: 0xc4c8d4, P: 0xe4dcc8 },
  },
  bora: {
    rows: [
      '...............k.', '......kkkkk...kLk', '.....kYYYYYk..kLk', '....kYyYYYyYk.kLk', '....kYSSSSSYk.kLk', '....kSeSSSeSk.kCk', '....kpSSsSSpk.kCk', '...kYkSSmSSkYkkLk', '...kYykkkkkyYkkLk',
      '...kYkTTzTTkYkkLk', '....kTTTzTTTk.kLk', '...kTkPTzTPkTkkLk', '...kTkPTzTPkTSkCk', '...kSkTTTTTkkkkCk', '....k.TTTTT...kLk', '.....kTTTTTk..kLk', '.....kTTkTTk..kLk', '.....kPPkPPk..kLk', '.....kkk.kkk...k.',
    ],
    pal: { k: INK, Y: 0xffe08a, y: 0xd89a48, S: 0xd8935a, s: 0xb86e40, e: INK, m: 0xa8483c, p: 0xf09a78, T: 0x20607a, P: 0x3fd8c8, z: 0xff7a9a, L: 0xfff0c8, C: 0xff7a5a },
  },
  baek: {
    rows: [
      '.....kkkk..', '..kkkRRRRk.', '.kRRRRRRRRk', 'kRRRRRRRRrk', '.krrrrrrrk.', '.kHSSSSSHk.', '.kGGGSGGGk.', '.kGeGGGeGk.', '.kGGGSGGGk.', '..kSSmSSk..',
      '..kYYYYYk..', '.kJyYYYyJk.', 'kJJJYyJJJJk', 'kJkJYyJJkJk', 'kJkJYyJJkJk', 'kSkJJJJJkSk', '.k.JJJJJ.k.', '..kPPkPPk..', '..kPPkPPk..', '..kkk.kkk..',
    ],
    pal: { k: INK, R: 0xb03a5c, r: 0x7a2444, H: 0x2a1c20, S: 0xf0c8a0, G: 0xf0e6c0, e: INK, m: 0x8a4a40, Y: 0xf0b83a, y: 0xb87a20, J: 0x3c3a4c, P: 0x26222e },
  },
  haneul: {
    rows: [
      '.............kkk.', '......kkkkk..kOkk', '.....kVVVVVk.kkOk', '....kVvVvVvVkkOk.', '....kVVVVVVVkOk..', '....kUUUUUUUkk...', '....kHSSSSSHk....', '....kHeSSSeHk....', '....kHSSsSSHk....', '...kHHSSmSSHHk...',
      '...kHHkkkkkHHk...', '..kkHHTTTTTHHk...', '.kWkHkTtTtTkHTk..', 'kWWkTkTTTTTkkTk..', 'kWWkSkTtTtTk.Sk..', 'kwWWkkTTTTTk.k...', '.kwwkkPPPPPk.....', '..kk.kPPkPPk.....', '.....kPPkPPk.....', '.....kkk.kkk.....',
    ],
    pal: { k: INK, V: 0x8a68d0, v: 0xb79aee, U: 0x5c3f9c, H: 0x3a2430, S: 0xf2ccaa, s: 0xd09a78, e: INK, m: 0xa04a50, T: 0x4a7a6a, t: 0x78a890, O: 0xa8683a, W: 0xe09a4a, w: 0xa8602c, P: 0x38406a },
  },
  sora: {
    rows: [
      '...b.kkk...', '...bkHHHkc.', '...kbHhHck.', '....kHHck..', '..kkHHcHkk.', '.kHHhHHHHHk', '.kHSSSSSHk.', '.kSeSSSeSk.', '.kpSSsSSpk.', '..kSSmSSk..',
      '...kkkkk...', '..kAAAAAk..', '.kAoAAAtAk.', 'kAkAAAAAkAk', 'kAkAtAoAkAk', 'kSkAAAAAkSk', '.kkApAAtkk.', '..kAAAAAk..', '..kPPkPPk..', '..kkk.kkk..',
    ],
    pal: { k: INK, H: 0xa8452a, h: 0xd87040, b: 0x4ad0c8, c: 0xf2d49a, S: 0xf6d4b4, s: 0xd8a080, e: INK, m: 0xb04a4a, p: 0xf08aa0, A: 0xf6efdc, o: 0xf39a2b, t: 0x2fb0b8, P: 0x54628c },
  },
  elder: {
    rows: [
      '.....kkkkk.......', '....kWWWWWk......', '...kWWWWWWWk.....', '...kWSSSSSWk.....', '...kWwSSSwWk.....', '...kSeSSSeSk.....', '...kSSSsSSSk.....', '....kSWWWSk......', '.....kWWWk.......',
      '....kCGcGCk.kkk..', '...kCGGcGGCkOOOk.', '..kCCGGcGGCCkkOk.', '..kCkGGYGGkCCSOk.', '..kSkGGYGGkkkkOk.', '...kkCCCCCk..kOk.', '....kCCCCCk..kOk.', '....kPPkPPk..kOk.', '....kPPkPPk..kOk.', '....kkk.kkk...k..',
    ],
    pal: { k: INK, W: 0xfafaf4, w: 0xd4d8e0, S: 0xd8a47a, s: 0xb07850, e: INK, G: 0x3f9a6a, c: 0xf6eccc, C: 0xf4ead4, Y: 0xe0507a, P: 0xb8b0c8, O: 0xa86a38 },
  },
};

export function regularTexture(scene: Phaser.Scene, id: RegularId): string {
  const key = `regular-${id}`;
  if (!scene.textures.exists(key)) fromRows(scene, key, centred(REGULAR_ROWS[id]), REGULAR_ROWS[id].pal);
  return key;
}

/** Pads a prop's empty side so the feet, not the whole picture, sit in the middle. */
function centred({ rows }: { rows: string[] }): string[] {
  const feet = rows[rows.length - 1].indexOf('kkk') + 3, w = Math.max(...rows.map((r) => r.length));
  const left = Math.max(0, w - 1 - feet * 2);
  return rows.map((r) => ('.'.repeat(left) + r).padEnd(Math.max(left + w, left + feet * 2 + 1), '.'));
}

// ---------- pixel sheets ----------
/** A small grid of colors that can outline itself, so the painters never read a canvas back. */
class Sheet {
  private px: (number | null)[];
  constructor(readonly w: number, readonly h: number) { this.px = new Array<number | null>(w * h).fill(null); }
  at(x: number, y: number): number | null { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.px[y * this.w + x]; }
  dot(c: number | null, x: number, y: number): this { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c; return this; }
  rect(c: number | null, x: number, y: number, w = 1, h = 1): this { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(c, x + i, y + j); return this; }
  /** One run per row: [y, x0, x1]. */
  runs(c: number, ...rows: [number, number, number][]): this { for (const [y, a, b] of rows) this.rect(c, a, y, b - a + 1, 1); return this; }
  oval(c: number, cx: number, cy: number, rx: number, ry: number): this {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.dot(c, x, y);
    return this;
  }
  line(c: number, x0: number, y0: number, x1: number, y1: number, t = 1): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.rect(c, Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), t, t);
    return this;
  }
  outline(c = INK): this {
    const edge: [number, number][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.at(x, y) === null && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => this.at(x + i, y + j) !== null)) edge.push([x, y]);
    }
    for (const [x, y] of edge) this.dot(c, x, y);
    return this;
  }
  canvas(): HTMLCanvasElement {
    return canvasOf(this.w, this.h, (c) => { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const v = this.at(x, y); if (v !== null) { c.fillStyle = css(rgb(v)); c.fillRect(x, y, 1, 1); } } });
  }
}
function canvasOf(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const el = document.createElement('canvas'); el.width = w; el.height = h;
  draw(el.getContext('2d')!);
  return el;
}
function cached(make: (id: RegularId) => HTMLCanvasElement): (id: RegularId) => HTMLCanvasElement {
  const done = new Map<RegularId, HTMLCanvasElement>();
  return (id) => { let c = done.get(id); if (!c) done.set(id, c = make(id)); return c; };
}

// ---------- busts ----------
/** Shoulders, neck, ears and a shaded face, with the eyes on row 12. */
function bust(s: Sheet, skin: number, shade: number, coat: number, coatShade: number): void {
  s.runs(coat, [18, 6, 17], [19, 4, 19], [20, 3, 20], [21, 2, 21], [22, 2, 21], [23, 2, 21]);
  s.rect(coatShade, 2, 22, 2, 2).rect(coatShade, 20, 21, 2, 3).rect(coatShade, 18, 20, 2, 1);
  s.rect(shade, 10, 16, 4, 3);
  s.runs(skin, [6, 8, 15], [7, 7, 16], [8, 7, 16], [9, 7, 16], [10, 7, 16], [11, 6, 17], [12, 6, 17], [13, 6, 17], [14, 7, 16], [15, 8, 15], [16, 9, 14]);
  s.rect(shade, 16, 8, 1, 6).rect(shade, 14, 15, 2, 1).rect(shade, 12, 13, 1, 1);
}
const eyes = (s: Sheet, c = INK) => s.rect(c, 9, 11, 1, 2).rect(c, 14, 11, 1, 2);

const BUSTS: Record<RegularId, (s: Sheet) => void> = {
  moon: (s) => {
    bust(s, 0xe0a878, 0xc08258, 0x2c4a86, 0x1c3060);
    eyes(s).rect(0xf4f4f0, 8, 9, 3, 1).rect(0xf4f4f0, 13, 9, 3, 1).rect(0xf0908a, 8, 13).rect(0xf0908a, 15, 13);
    s.runs(0xf6f6f2, [12, 6, 7], [13, 6, 7], [14, 6, 17], [15, 6, 17], [16, 7, 16], [17, 7, 16], [18, 8, 15], [19, 9, 14], [20, 11, 12]).rect(0xf6f6f2, 16, 12, 2, 2);
    s.rect(0xc8ccd8, 9, 17).rect(0xc8ccd8, 14, 16).rect(0xc8ccd8, 12, 19).rect(0xc8ccd8, 15, 17).rect(0x9a4a40, 11, 15, 2, 1);
    s.rect(0xffd04a, 7, 21, 1, 1).rect(0xffd04a, 16, 21, 1, 1).rect(0xffd04a, 4, 19, 2, 1).rect(0xffd04a, 18, 19, 2, 1);
    s.runs(0xf8f6ec, [1, 6, 17], [2, 4, 19], [3, 4, 19], [4, 5, 18]).rect(0xc8ccd8, 15, 3, 4, 1).rect(0xc8ccd8, 14, 4, 5, 1);
    s.rect(0x2c4a86, 6, 5, 12, 2).rect(0xffd04a, 11, 4, 2, 3).rect(0xfff4b0, 11, 4).runs(0x141c38, [7, 5, 18], [8, 7, 16]);
  },
  bora: (s) => {
    s.runs(0xe0a850, [7, 4, 19], [8, 4, 19], [9, 4, 19], [10, 3, 20], [11, 3, 20], [12, 3, 20], [13, 3, 20], [14, 3, 20], [15, 3, 20], [16, 4, 19], [17, 4, 19], [18, 5, 18]);
    bust(s, 0xd8935a, 0xb87040, 0x20607a, 0x143e54);
    s.rect(0xd8935a, 8, 16, 8, 1).rect(0xb87040, 10, 17, 4, 1);
    s.runs(0xffe08a, [2, 8, 15], [3, 6, 17], [4, 5, 18], [5, 5, 18], [6, 4, 10], [7, 4, 8], [8, 4, 7], [9, 3, 6], [10, 3, 5], [11, 3, 5], [12, 3, 4], [13, 3, 4], [6, 14, 19], [7, 16, 19], [8, 17, 19], [9, 17, 20], [10, 18, 20], [11, 18, 20]);
    s.rect(0xfff4c8, 8, 3, 4, 1).rect(0xfff4c8, 6, 5, 2, 1).rect(0xd89a48, 13, 4, 1, 2).rect(0xd89a48, 5, 9, 1, 4).rect(0xd89a48, 18, 8, 1, 4);
    eyes(s).rect(0xfff8ec, 11, 14, 2, 1).rect(0xb0504a, 11, 15, 2, 1).rect(0xb0504a, 10, 14).rect(0xb0504a, 13, 14).rect(0xf09a78, 7, 13, 2, 1).rect(0xf09a78, 15, 13, 2, 1);
    s.rect(0x3fd8c8, 4, 20, 3, 1).rect(0x3fd8c8, 17, 20, 3, 1).rect(0x3fd8c8, 9, 18, 6, 1).rect(0xff7a9a, 12, 19, 1, 5);
  },
  baek: (s) => {
    bust(s, 0xf0c8a0, 0xd0a078, 0x3c3a4c, 0x282636);
    s.rect(0x2a1c20, 6, 7, 2, 4).rect(0x2a1c20, 16, 7, 2, 4);
    for (const x of [7, 13]) s.rect(0xf0d890, x, 10, 5, 4).rect(0xeaf6fa, x + 1, 11, 3, 2).rect(INK, x + 2, 11, 1, 2);
    s.rect(0xf0d890, 12, 11).rect(0x5a3a30, 8, 9, 3, 1).rect(0x5a3a30, 14, 8, 3, 1).rect(0x8a4a40, 11, 15, 3, 1);
    s.runs(0xf0b83a, [17, 7, 16], [18, 6, 17], [19, 7, 16], [20, 12, 15], [21, 12, 15], [22, 12, 15], [23, 12, 15]).rect(0xb87a20, 7, 19, 9, 1).rect(0xb87a20, 15, 20, 1, 4).rect(0xb87a20, 12, 22, 3, 1);
    s.runs(0xb03a5c, [1, 9, 18], [2, 6, 20], [3, 4, 21], [4, 4, 21], [5, 4, 20], [6, 6, 18]).rect(0x7a2444, 6, 6, 13, 1).rect(0x7a2444, 17, 5, 4, 1).rect(0xd8607e, 7, 3, 5, 1).rect(0xb03a5c, 14, 0, 1, 1);
  },
  haneul: (s) => {
    s.runs(0x3a2430, ...Array.from({ length: 15 }, (_, i): [number, number, number] => [7 + i, i < 6 ? 5 : 4, i < 6 ? 18 : 19]));
    bust(s, 0xf2ccaa, 0xd0a080, 0x4a7a6a, 0x345a50);
    s.runs(0x3a2430, [7, 6, 17], [8, 6, 9], [9, 6, 7], [8, 14, 17], [9, 16, 17]).rect(0x3a2430, 5, 10, 2, 12).rect(0x3a2430, 17, 10, 2, 12).rect(0x6a4450, 5, 12, 1, 7).rect(0x6a4450, 17, 13, 1, 6);
    s.rect(INK, 9, 12, 2, 1).rect(INK, 13, 12, 2, 1).rect(0xe89a90, 8, 13).rect(0xe89a90, 15, 13).rect(0xa04a50, 11, 14, 2, 1);
    s.runs(0x8a68d0, [1, 8, 15], [2, 6, 17], [3, 6, 17], [4, 5, 18], [5, 5, 18]).rect(0x5c3f9c, 5, 6, 14, 2);
    for (let x = 6; x < 18; x += 3) s.rect(0xb79aee, x, 3, 1, 2).rect(0x8a68d0, x, 6, 1, 2);
    // The strap, and the guitar's neck over the shoulder.
    s.line(0xe0903a, 7, 23, 15, 19, 2).line(0xa8683a, 19, 16, 22, 9, 2).rect(0xe09a4a, 21, 6, 3, 3).rect(0xf6ecd0, 23, 6).rect(0xf6ecd0, 21, 8);
  },
  sora: (s) => {
    s.oval(0xa8452a, 12, 3, 4, 3.2).rect(0xd87040, 10, 1, 3, 1).line(0xf2d49a, 7, 6, 17, 0, 1).rect(0x4ad0c8, 5, 6, 2, 2).rect(0xc8ccd8, 7, 6);
    bust(s, 0xf6d4b4, 0xdcaa88, 0xf6efdc, 0xd4c8b0);
    s.runs(0xa8452a, [5, 7, 16], [6, 6, 17], [7, 5, 18], [8, 5, 11], [9, 5, 8], [10, 5, 6], [11, 5, 5], [12, 5, 5], [8, 15, 18], [9, 17, 18], [10, 17, 18], [11, 18, 18], [12, 18, 18]).rect(0xd87040, 8, 6, 4, 1).rect(0xd87040, 6, 8, 2, 1);
    eyes(s).rect(0xf08aa0, 7, 13, 2, 1).rect(0xf08aa0, 15, 13, 2, 1).rect(0xb04a4a, 10, 14).rect(0xb04a4a, 11, 15, 2, 1).rect(0xb04a4a, 13, 14).rect(0x2fb0b8, 14, 9, 2, 1);
    s.rect(0xc8bca0, 9, 18, 6, 1).rect(0xf39a2b, 5, 20, 2, 2).rect(0xf39a2b, 7, 21).rect(0x2fb0b8, 15, 20, 2, 1).rect(0x2fb0b8, 16, 21, 2, 1).rect(0xe0507a, 10, 21, 2, 2).rect(0xf5d94a, 18, 23).rect(0x5ab06a, 13, 23, 2, 1);
  },
  elder: (s) => {
    s.oval(0xfafaf4, 12, 7, 6.6, 5.6);
    bust(s, 0xd8a47a, 0xb88058, 0xf4ead4, 0xd0c4a8);
    s.runs(0xfafaf4, [3, 8, 15], [4, 6, 17], [5, 6, 17], [6, 6, 9], [7, 5, 7], [8, 5, 6], [9, 5, 6], [10, 5, 6], [6, 14, 18], [7, 16, 18], [8, 17, 18], [9, 17, 18], [10, 17, 18]).rect(0xd4d8e0, 9, 4, 4, 1).rect(0xd4d8e0, 17, 8, 1, 3);
    s.rect(0xfafaf4, 8, 10, 3, 1).rect(0xfafaf4, 13, 10, 3, 1).rect(INK, 8, 12, 3, 1).rect(INK, 13, 12, 3, 1).rect(0xb88058, 7, 13).rect(0xb88058, 10, 8, 4, 1).rect(0xe89880, 8, 13, 2, 1).rect(0xe89880, 14, 13, 2, 1);
    s.runs(0xfafaf4, [14, 9, 14], [16, 10, 13], [17, 10, 13], [18, 11, 12]).rect(0x9a5040, 11, 15, 2, 1);
    s.runs(0x3f9a6a, [19, 5, 8], [20, 5, 9], [21, 5, 10], [22, 5, 10], [23, 5, 10], [19, 15, 18], [20, 14, 18], [21, 13, 18], [22, 13, 18], [23, 13, 18]).rect(0x2c7450, 16, 20, 3, 4).rect(0xe0507a, 11, 20, 2, 2).rect(0xe0507a, 12, 22, 1, 2).rect(0xffd04a, 6, 22, 2, 1).rect(0xffd04a, 16, 22, 2, 1);
  },
};
export const portraitCanvas = cached((id) => { const s = new Sheet(24, 24); BUSTS[id](s); return s.outline().canvas(); });

// ---------- Polaroids ----------
type Ctx = CanvasRenderingContext2D;
const box = (c: Ctx, col: number, x: number, y: number, w = 1, h = 1) => { c.fillStyle = css(rgb(col)); c.fillRect(x, y, w, h); };
const PHOTO = { x: 3, y: 3, w: 34, h: 33 };
/** Each scene is painted in photo pixels, 34 by 33. */
const SCENES: Record<RegularId, (c: Ctx) => void> = {
  moon: (c) => { // the ferry pulling out
    ditherGradient(c, 0, 0, 34, 20, [0x6ab8e4, 0xfde6b8], 6); ditherGradient(c, 0, 20, 34, 13, [0x3fb0c0, 0x1d5f8a], 4);
    box(c, 0xffffff, 17, 15, 17, 4); box(c, 0xffffff, 21, 11, 11, 4); box(c, 0xd8503a, 25, 7, 4, 4); box(c, 0x2c4a86, 15, 18, 19, 3);
    for (let x = 22; x < 32; x += 3) box(c, 0x2c4a86, x, 12, 2, 2);
    for (let x = 0; x < 34; x += 5) box(c, 0xc8f0ee, x, 23 + (x % 3), 3, 1);
  },
  bora: (c) => { // a wave about to break
    ditherGradient(c, 0, 0, 34, 14, [0x5fc4ec, 0xd8f4f0], 5); ditherGradient(c, 0, 14, 34, 19, [0x36c8c4, 0x1c7aa0], 6);
    for (let x = 0; x < 34; x++) { const y = Math.round(15 - Math.max(0, 9 - Math.abs(x - 27)) * 0.9); box(c, 0x2ab4bc, x, y, 1, 18 - y); box(c, 0xf4fffa, x, y, 1, 2); }
    box(c, 0xfff0a0, 3, 3, 5, 5); box(c, 0xf2dca0, 0, 29, 34, 4);
  },
  baek: (c) => { // a corner table under the lanterns
    ditherGradient(c, 0, 0, 34, 33, [0x4a2a3a, 0x7a3e3a, 0xb0643c], 6);
    for (const x of [3, 27]) { box(c, 0x2a1820, x + 1, 0, 1, 4); box(c, 0xffd070, x - 1, 4, 5, 5); box(c, 0xff9a4a, x - 1, 6, 5, 1); }
    for (let x = 0; x < 34; x += 8) box(c, 0x3a2030, x, 12, 1, 14);
    box(c, 0xe0b070, 0, 27, 34, 2); box(c, 0x8a5a34, 0, 29, 34, 4); box(c, 0xf6f4ea, 0, 25, 6, 2); box(c, 0xf08a6a, 1, 24, 4, 1);
  },
  haneul: (c) => { // the pier under a full moon
    ditherGradient(c, 0, 0, 34, 20, [0x141440, 0x3a2f78, 0x7a5aa0], 6); ditherGradient(c, 0, 20, 34, 13, [0x2c2c6a, 0x14183c], 4);
    box(c, 0xfff4d0, 26, 3, 5, 7); box(c, 0xfff4d0, 25, 4, 7, 5);
    for (const [x, y] of [[3, 3], [8, 8], [2, 13], [14, 2], [20, 6], [31, 14]]) box(c, 0xffffff, x, y);
    for (let y = 21; y < 28; y += 2) box(c, 0xf0dcb8, 27 - (y % 3), y, 4, 1);
    box(c, 0x6a4430, 0, 28, 34, 5); for (let x = 3; x < 34; x += 7) box(c, 0x3a2420, x, 28, 1, 5);
  },
  sora: (c) => { // canola fields under Seongsan
    ditherGradient(c, 0, 0, 34, 20, [0xf08a6a, 0xffc87a, 0xfff0c0], 6);
    for (let x = 14; x < 34; x++) { const h = Math.min(9, (x - 13) * 2, (34 - x) * 3); box(c, 0x6a5a8a, x, 20 - h, 1, h); }
    box(c, 0x4aa0b0, 0, 18, 34, 3); ditherGradient(c, 0, 21, 34, 12, [0xffe04a, 0xe8b820], 3);
    for (let i = 0; i < 26; i++) box(c, i % 3 ? 0x7aa83a : 0xfff8b0, (i * 11) % 34, 22 + ((i * 7) % 11), 1, i % 3 ? 2 : 1);
  },
  elder: (c) => { // a tangerine tree behind the basalt wall
    ditherGradient(c, 0, 0, 34, 22, [0x8ad0ec, 0xe8f4e0], 5); box(c, 0x5a9a4a, 0, 20, 34, 13);
    box(c, 0x6a4428, 28, 12, 2, 10); box(c, 0x2f7a44, 22, 3, 12, 11); box(c, 0x4a9a54, 24, 2, 9, 4);
    for (const [x, y] of [[24, 6], [29, 5], [32, 9], [26, 11], [30, 12]]) box(c, 0xf8922a, x, y, 2, 2);
    for (let y = 21; y < 29; y += 3) for (let x = -(y % 2) * 3; x < 34; x += 6) { box(c, 0x2c2834, x, y, 6, 3); box(c, 0x5c5868, x + 1, y, 4, 2); }
  },
};
export const polaroidCanvas = cached((id) => canvasOf(40, 46, (c) => {
  box(c, 0xc8bfae, 0, 0, 40, 46); box(c, 0xfbf7ec, 0, 0, 39, 45);
  // Painted on its own sheet, because the dithered skies ignore a canvas offset.
  c.drawImage(canvasOf(PHOTO.w, PHOTO.h, (p) => { SCENES[id](p); p.drawImage(portraitCanvas(id), 5, PHOTO.h - 24); }), PHOTO.x, PHOTO.y);
  // A line of handwriting and a heart.
  [5, 6, 3, 4].forEach((w, i) => box(c, 0x5a5470, 6 + i * 6, 40 + (i % 2), w - 1, 1));
  const heart = REGULAR_COLORS[id]; box(c, heart, 31, 39, 2, 2); box(c, heart, 34, 39, 2, 2); box(c, heart, 31, 40, 5, 2); box(c, heart, 32, 42, 3, 1); box(c, heart, 33, 43);
}));

// ---------- keepsakes ----------
const KEEPSAKES: Record<RegularId, (s: Sheet) => void> = {
  moon: (s) => { // brass ferry bell
    s.rect(0x8a5a24, 14, 1, 4, 3).rect(0xc88a30, 11, 3, 10, 2);
    s.runs(0xe0a63a, [5, 12, 19], [6, 11, 20], [7, 10, 21], [8, 10, 21], ...Array.from({ length: 9 }, (_, i): [number, number, number] => [9 + i, 9, 22]), [18, 8, 23], [19, 7, 24], [20, 6, 25], [21, 5, 26], [22, 4, 27]);
    s.rect(0xb87824, 19, 7, 2, 11).rect(0xb87824, 21, 12, 1, 7).rect(0xfff0a0, 11, 8, 2, 9).rect(0xffd870, 13, 7, 2, 12).rect(0x8a5a24, 4, 23, 24, 2).rect(0xffe48a, 6, 22, 9, 1).rect(0x8a5a24, 9, 17, 14, 1);
    s.oval(0x6a4420, 15.5, 26, 2.6, 2.4).rect(0xd8503a, 15, 28, 2, 2);
  },
  bora: (s) => { // surfboard fin
    s.runs(0x2fc4b8, ...Array.from({ length: 23 }, (_, i): [number, number, number] => { const t = i / 22; return [3 + i, Math.round(20 - 15 * Math.pow(t, 0.62)), Math.round(24 + Math.sin(t * 3.1) * -4 + t * 2)]; }));
    for (let i = 4; i < 22; i++) s.rect(0x9af4e8, Math.round(21 - 15 * Math.pow(i / 22, 0.62)), 3 + i, 2, 1);
    for (let i = 0; i < 5; i++) s.line(0xff7a9a, 11 + i, 15 + i, 20, 13 + i);
    s.rect(0xfff4d8, 10, 21, 13, 1).rect(0x1a7a8a, 5, 26, 22, 3).rect(0xc8d4dc, 8, 27).rect(0xc8d4dc, 23, 27);
  },
  baek: (s) => { // fountain pen, its line still wet
    s.line(0x5a2038, 14, 15, 25, 4, 4).line(0xb03a5c, 13, 15, 24, 4, 3).line(0xe07a94, 13, 15, 23, 5, 1);
    s.rect(0xffd04a, 24, 2, 5, 3).line(0xffd04a, 21, 3, 17, 7, 1).line(0xffd04a, 14, 13, 17, 16, 2).line(0x3c3a4c, 10, 17, 13, 14, 4);
    s.line(0xf0d890, 7, 22, 10, 19, 3).line(0xffd04a, 5, 25, 7, 23, 2).dot(INK, 9, 21).dot(INK, 7, 23);
    s.runs(0x3f5a9a, [28, 4, 8], [27, 9, 12], [28, 13, 16], [27, 17, 20], [28, 21, 26]);
  },
  haneul: (s) => { // guitar pick on a cord
    s.line(0x8a5a34, 5, 2, 14, 13, 1).line(0x8a5a34, 26, 2, 17, 13, 1).line(0xc08a54, 6, 2, 15, 13, 1);
    s.runs(0x9a78e0, [13, 11, 20], [14, 8, 23], [15, 7, 24], [16, 7, 24], [17, 7, 24], [18, 7, 24], [19, 8, 23], [20, 8, 23], [21, 9, 22], [22, 10, 21], [23, 10, 21], [24, 11, 20], [25, 12, 19], [26, 13, 18], [27, 14, 17], [28, 15, 16]);
    s.rect(0xc8b0ff, 9, 15, 6, 1).rect(0xc8b0ff, 8, 16, 2, 3).rect(0x6a4ab0, 21, 19, 2, 1).rect(0x6a4ab0, 20, 21, 2, 2).rect(0x6a4ab0, 18, 24, 2, 1);
    s.rect(0xe8c060, 14, 12, 4, 3).rect(0x5a3a20, 15, 13, 2, 1);
    // A crescent, scratched into it.
    s.oval(0xfff0c0, 15.5, 20, 3.4, 3.4).oval(0x9a78e0, 17, 19, 2.8, 2.8);
  },
  sora: (s) => { // the harbor at dusk, framed
    s.rect(0x8a5a30, 2, 5, 28, 23).rect(0xc88a4a, 2, 5, 28, 2).rect(0xc88a4a, 2, 5, 2, 23).rect(0xf6efdc, 4, 7, 24, 19);
    [0x5a3a80, 0x8a4a86, 0xc85a7a, 0xf0805a, 0xffb050].forEach((c, i) => s.rect(c, 5, 8 + i * 2, 22, 2));
    s.rect(0x33508a, 5, 18, 22, 7).oval(0xfff0b0, 11, 16, 2.5, 2.5).rect(0x33508a, 8, 18, 7, 2).rect(0xffc870, 9, 19, 5, 1).rect(0xffc870, 10, 21, 3, 1).rect(0xffc870, 9, 23, 4, 1);
    s.rect(0x241a34, 18, 19, 7, 2).rect(0x241a34, 21, 12, 1, 7).rect(0xf6efdc, 22, 13, 2, 5).rect(0x4a2a50, 5, 15, 3, 3).rect(0x5a78b0, 17, 22, 8, 1).line(0x5a3a20, 12, 4, 15, 1).line(0x5a3a20, 16, 1, 19, 4);
  },
  elder: (s) => { // dol hareubang
    const stone = 0x7c7888, hi = 0xa8a4b2, lo = 0x565264;
    s.runs(stone, [2, 12, 19], [3, 10, 21], [4, 10, 21], [5, 9, 22], [6, 7, 24], [7, 7, 24]).rect(stone, 9, 8, 14, 8).rect(stone, 7, 16, 18, 12).rect(lo, 6, 28, 20, 2);
    s.rect(hi, 12, 3, 5, 1).rect(hi, 8, 6, 12, 1).rect(lo, 9, 8, 14, 1).rect(lo, 21, 9, 2, 7).rect(lo, 23, 17, 2, 11).rect(hi, 7, 17, 1, 9);
    for (const x of [10, 17]) s.rect(hi, x, 9, 5, 4).rect(0x2c2834, x + 1, 10, 3, 2);
    s.rect(hi, 15, 10, 2, 4).rect(lo, 14, 14, 4, 1).rect(0x2c2834, 13, 15, 6, 1);
    s.rect(hi, 8, 19, 8, 3).rect(lo, 8, 22, 8, 1).rect(hi, 15, 23, 8, 3).rect(lo, 15, 26, 8, 1);
    for (const [x, y] of [[12, 5], [20, 4], [10, 25], [20, 18], [12, 17], [18, 20], [22, 7]]) s.dot(lo, x, y);
    s.rect(0xf8922a, 24, 26, 4, 4).rect(0x4a9a54, 26, 25, 2, 1).rect(0xffc060, 25, 27);
  },
};
export const keepsakeCanvas = cached((id) => { const s = new Sheet(32, 32); KEEPSAKES[id](s); return s.outline().canvas(); });
