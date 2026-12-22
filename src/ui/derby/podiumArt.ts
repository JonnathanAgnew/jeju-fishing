// The podium on the results card: basalt-and-tangerine steps, the medal cups, and whoever earned a
// place on them. The player takes the step they won; locals fill the rest.
import type Phaser from 'phaser';
import type { Medal } from '../../config/derbyData';
import { state } from '../../state/GameState';
import { AVATAR_SIZE } from '../../config/avatarData';
import { ensureAvatar } from '../avatarArt';
import { hash } from '../hallabong/px';
import { LOCALS } from './portArt';

export const POD_W = 188, POD_H = 128;
const FLOOR = 118, INK = '#1c1a2c';
const STEPS: { m: Exclude<Medal, 'none'>; x: number; w: number; h: number; n: string[] }[] = [
  { m: 'silver', x: 20, w: 44, h: 34, n: ['###', '..#', '###', '#..', '###'] },
  { m: 'gold', x: 64, w: 48, h: 50, n: ['.#.', '##.', '.#.', '.#.', '###'] },
  { m: 'bronze', x: 112, w: 44, h: 22, n: ['###', '..#', '.##', '..#', '###'] },
];
const METAL = {
  gold: ['#fff6b8', '#ffd23e', '#d8901c', '#8a5410'],
  silver: ['#ffffff', '#d2dfe8', '#8fa2b4', '#4e5f74'],
  bronze: ['#ffd8ac', '#e09450', '#a85c2c', '#6a3418'],
};
const CUP = ['.kkkkkkkkkkk.', 'kkahbbbbbckkk', 'k.kahbbbck..k', 'k.kahbbbck..k', 'kkkahbbbckkkk', '.kkkabbckkkk.', '....kabck....', '.....kbk.....', '.....kbk.....', '....kabck....', '...kkkkkkk...', '...kdddddk...', '...kkkkkkk...'];

type C = CanvasRenderingContext2D;
const r = (c: C, x: number, y: number, w: number, h: number, col: string, a = 1) => { c.globalAlpha = a; c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); c.globalAlpha = 1; };

export function drawCup(c: C, m: Exclude<Medal, 'none'>, x: number, y: number, shine = -1): void {
  const p = METAL[m], map: Record<string, string> = { k: INK, a: p[1], h: p[0], b: p[1], c: p[2], d: '#4a3a44' };
  CUP.forEach((row, j) => [...row].forEach((ch, i) => { if (map[ch]) r(c, x + i, y + j, 1, 1, shine >= 0 && ch !== 'k' && Math.abs(i - j * 0.5 - shine) < 1 ? '#ffffff' : map[ch]); }));
}

export class Podium {
  readonly canvas = document.createElement('canvas');
  private bits: { x: number; y: number; vx: number; vy: number; c: string; ph: number }[] = [];
  private hue = ['#e2503c', '#ffd23e', '#2f8fb0', '#f8f2e2', '#3f9c70', '#f39a2b'];
  constructor(private scene: Phaser.Scene, private medal: Medal, still: boolean) {
    this.canvas.width = POD_W; this.canvas.height = POD_H;
    const n = still ? 0 : medal === 'gold' ? 90 : medal === 'silver' ? 48 : medal === 'bronze' ? 22 : 0;
    for (let i = 0; i < n; i++) this.bits.push({ x: Math.random() * POD_W, y: -Math.random() * 190, vx: 6 + Math.random() * 10, vy: 26 + Math.random() * 26, c: this.hue[i % 6], ph: Math.random() * 6 });
    this.still = still;
    this.draw(0, 0);
  }
  private still: boolean;

  private person(c: C, who: number, x: number, y: number, frame: number): void {
    const keys = ensureAvatar(this.scene, who < 0 ? state.avatar : LOCALS[who]);
    const src = this.scene.textures.get(keys.texture).getSourceImage() as HTMLCanvasElement, { w, h } = AVATAR_SIZE;
    c.drawImage(src, frame * w, 0, w, h, Math.round(x - w / 2), Math.round(y - h), w, h);
  }

  draw(t: number, dt: number): void {
    const c = this.canvas.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, POD_W, POD_H);
    const won = STEPS.find((s) => s.m === this.medal);
    // Sun rays behind the winner's step.
    if (won) {
      const cx = won.x + won.w / 2, cy = FLOOR - won.h - 20, spin = this.still ? 0.2 : t * 0.25, col = METAL[won.m][1];
      for (let y = 0; y < FLOOR; y++) for (let x = 0; x < POD_W; x += 2) {
        const d = Math.hypot(x - cx, y - cy), a = Math.atan2(y - cy, x - cx) + spin;
        if (d < 82 && Math.sin(a * 9) > 0.35) r(c, x, y, 2, 1, col, 0.26 * (1 - d / 82) * Math.min(1, (POD_W - x) / 34, x / 34));
      }
    }
    r(c, 6, FLOOR, POD_W - 12, 3, '#d8c8aa'); r(c, 6, FLOOR, POD_W - 12, 1, '#fff4d8'); r(c, 6, FLOOR + 3, POD_W - 12, 5, '#8a7a6c'); r(c, 6, FLOOR + 8, POD_W - 12, 1, INK);
    for (const s of STEPS) {
      const y = FLOOR - s.h, p = METAL[s.m], lit = s.m === this.medal;
      r(c, s.x, y - 1, s.w, s.h + 1, INK);
      r(c, s.x + 1, y, s.w - 2, s.h, '#4c4656'); r(c, s.x + 1, y, s.w - 2, 5, p[1]); r(c, s.x + 1, y, s.w - 2, 1, p[0]); r(c, s.x + 1, y + 4, s.w - 2, 1, p[2]);
      r(c, s.x + 1, y + 5, 3, s.h - 5, '#6a6374'); r(c, s.x + s.w - 5, y + 5, 4, s.h - 5, '#39343f');
      for (let i = 0; i < s.w * s.h * 0.035; i++) r(c, s.x + 5 + hash(i, s.x) * (s.w - 11), y + 7 + hash(s.x, i) * (s.h - 9), 1, 1, '#363040');
      s.n.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') { r(c, s.x + s.w / 2 - 4 + i * 3, y + 8 + j * 2.4, 3, 3, INK); } }));
      s.n.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') r(c, s.x + s.w / 2 - 5 + i * 3, y + 7 + j * 2.4, 3, 3, p[lit ? 0 : 1]); }));
    }
    const hop = (k: number) => (this.still ? 0 : Math.round(Math.abs(Math.sin(t * k)) * 5));
    const blink = t % 3.1 < 0.13 ? 2 : 0;
    STEPS.forEach((s, i) => {
      const mine = s.m === this.medal, x = s.x + s.w / 2, y = FLOOR - s.h - (mine ? hop(5.2) : 0);
      this.person(c, mine ? -1 : [2, 0, 5][i], x, y, mine ? blink : Math.floor(t * 1.7 + i) % 2);
      if (mine) drawCup(c, s.m, x - 6, y - 47 - (this.still ? 0 : Math.round(Math.sin(t * 5.2) * 1)), this.still ? -1 : ((t * 9) % 26) - 4);
      else drawCup(c, s.m, x + (s.m === 'silver' ? -24 : 11), y - 13);
    });
    if (!won) this.person(c, -1, POD_W - 16, FLOOR + 3, blink || Math.floor(t * 1.9) % 2);
    for (const b of this.bits) {
      b.y += b.vy * dt; b.x += (b.vx + Math.sin(t * 3 + b.ph) * 14) * dt;
      if (b.y > POD_H && t < 7) { b.y = -4; b.x = Math.random() * POD_W - 10; }
      const f = Math.abs(Math.sin(t * 6 + b.ph));
      r(c, b.x, b.y, 2, f > 0.5 ? 3 : 1, b.c);
    }
  }
}
