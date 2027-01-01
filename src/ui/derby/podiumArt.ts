// The podium on the results card: basalt-and-tangerine steps with the round's first three on them, cups beside
// them, and whoever came fourth on the ground. Places only: the purse is a matter of the player's own score.
import { DERBY_RIVALS } from '../../config/derbyData';
import { state } from '../../state/GameState';
import { AVATAR_SIZE } from '../../config/avatarData';
import type { Standing } from '../../systems/DerbyRivals';
import { hash } from '../hallabong/px';
import { SPRITE_DENSITY } from '../hires';
import { type FramePose, personOf, STAND } from '../people/person';
import { personCanvas } from '../people/sprites';
import { RIVALS } from './rivalArt';

const IDLE: FramePose[] = [STAND, { ...STAND, bob: 1 }, { ...STAND, blink: true }];
const POD_W = 188, POD_H = 128;
const FLOOR = 118, INK = '#1c1a2c';
type Cup = 'gold' | 'silver' | 'bronze';
const STEPS: { m: Cup; place: number; x: number; w: number; h: number; n: string[] }[] = [
  { m: 'silver', place: 2, x: 20, w: 44, h: 34, n: ['###', '..#', '###', '#..', '###'] },
  { m: 'gold', place: 1, x: 64, w: 48, h: 50, n: ['.#.', '##.', '.#.', '.#.', '###'] },
  { m: 'bronze', place: 3, x: 112, w: 44, h: 22, n: ['###', '..#', '.##', '..#', '###'] },
];
const METAL = {
  gold: ['#fff6b8', '#ffd23e', '#d8901c', '#8a5410'],
  silver: ['#ffffff', '#d2dfe8', '#8fa2b4', '#4e5f74'],
  bronze: ['#ffd8ac', '#e09450', '#a85c2c', '#6a3418'],
};
const CUP = ['.kkkkkkkkkkk.', 'kkahbbbbbckkk', 'k.kahbbbck..k', 'k.kahbbbck..k', 'kkkahbbbckkkk', '.kkkabbckkkk.', '....kabck....', '.....kbk.....', '.....kbk.....', '....kabck....', '...kkkkkkk...', '...kdddddk...', '...kkkkkkk...'];

type C = CanvasRenderingContext2D;
const r = (c: C, x: number, y: number, w: number, h: number, col: string, a = 1) => { c.globalAlpha = a; c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); c.globalAlpha = 1; };

function drawCup(c: C, m: Cup, x: number, y: number, shine = -1): void {
  const p = METAL[m], map: Record<string, string> = { k: INK, a: p[1], h: p[0], b: p[1], c: p[2], d: '#4a3a44' };
  CUP.forEach((row, j) => [...row].forEach((ch, i) => { if (map[ch]) r(c, x + i, y + j, 1, 1, shine >= 0 && ch !== 'k' && Math.abs(i - j * 0.5 - shine) < 1 ? '#ffffff' : map[ch]); }));
}

export class Podium {
  readonly canvas = document.createElement('canvas');
  private bits: { x: number; y: number; vx: number; vy: number; c: string; ph: number }[] = [];
  private hue = ['#e2503c', '#ffd23e', '#2f8fb0', '#f8f2e2', '#3f9c70', '#f39a2b'];
  private yours: number;
  /** Breathing in, out and blinking: the three rivals, then you. */
  private people: HTMLCanvasElement[][] = [];

  constructor(private standings: Standing[], private still: boolean) {
    this.canvas.width = POD_W * SPRITE_DENSITY; this.canvas.height = POD_H * SPRITE_DENSITY;
    this.yours = standings.find((s) => s.you)!.place;
    const n = still ? 0 : [90, 48, 22, 0][this.yours - 1];
    for (let i = 0; i < n; i++) this.bits.push({ x: Math.random() * POD_W, y: -Math.random() * 190, vx: 6 + Math.random() * 10, vy: 26 + Math.random() * 26, c: this.hue[i % 6], ph: Math.random() * 6 });
    this.draw(0, 0);
  }

  private person(c: C, place: number, x: number, y: number, frame: number): void {
    const who = this.standings[place - 1], i = who.you ? 3 : DERBY_RIVALS.findIndex((d) => d.name === who.name), { w, h } = AVATAR_SIZE;
    const pics = (this.people[i] ??= IDLE.map((p) => personCanvas(who.you ? personOf(state.avatar) : RIVALS[i], p)));
    c.drawImage(pics[frame], Math.round(x - w / 2), Math.round(y - h), w, h);
  }

  draw(t: number, dt: number): void {
    const c = this.canvas.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    c.setTransform(SPRITE_DENSITY, 0, 0, SPRITE_DENSITY, 0, 0);
    c.clearRect(0, 0, POD_W, POD_H);
    // Sun rays behind your step.
    const mine = STEPS.find((s) => s.place === this.yours);
    if (mine) {
      const cx = mine.x + mine.w / 2, cy = FLOOR - mine.h - 20, spin = this.still ? 0.2 : t * 0.25, col = METAL[mine.m][1];
      for (let y = 0; y < FLOOR; y++) for (let x = 0; x < POD_W; x += 2) {
        const d = Math.hypot(x - cx, y - cy), a = Math.atan2(y - cy, x - cx) + spin;
        if (d < 82 && Math.sin(a * 9) > 0.35) r(c, x, y, 2, 1, col, 0.26 * (1 - d / 82) * Math.min(1, (POD_W - x) / 34, x / 34));
      }
    }
    r(c, 6, FLOOR, POD_W - 12, 3, '#d8c8aa'); r(c, 6, FLOOR, POD_W - 12, 1, '#fff4d8'); r(c, 6, FLOOR + 3, POD_W - 12, 5, '#8a7a6c'); r(c, 6, FLOOR + 8, POD_W - 12, 1, INK);
    for (const s of STEPS) {
      const y = FLOOR - s.h, p = METAL[s.m], lit = s === mine;
      r(c, s.x, y - 1, s.w, s.h + 1, INK);
      r(c, s.x + 1, y, s.w - 2, s.h, '#4c4656'); r(c, s.x + 1, y, s.w - 2, 5, p[1]); r(c, s.x + 1, y, s.w - 2, 1, p[0]); r(c, s.x + 1, y + 4, s.w - 2, 1, p[2]);
      r(c, s.x + 1, y + 5, 3, s.h - 5, '#6a6374'); r(c, s.x + s.w - 5, y + 5, 4, s.h - 5, '#39343f');
      for (let i = 0; i < s.w * s.h * 0.035; i++) r(c, s.x + 5 + hash(i, s.x) * (s.w - 11), y + 7 + hash(s.x, i) * (s.h - 9), 1, 1, '#363040');
      s.n.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') { r(c, s.x + s.w / 2 - 4 + i * 3, y + 8 + j * 2.4, 3, 3, INK); } }));
      s.n.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') r(c, s.x + s.w / 2 - 5 + i * 3, y + 7 + j * 2.4, 3, 3, p[lit ? 0 : 1]); }));
    }
    const hop = this.still ? 0 : Math.round(Math.abs(Math.sin(t * 5.2)) * 5), blink = t % 3.1 < 0.13 ? 2 : 0;
    STEPS.forEach((s, i) => {
      const you = s === mine, x = s.x + s.w / 2, y = FLOOR - s.h - (you ? hop : 0);
      this.person(c, s.place, x, y, you ? blink : Math.floor(t * 1.7 + i) % 2);
      if (you) drawCup(c, s.m, x - 6, y - 47 - (this.still ? 0 : Math.round(Math.sin(t * 5.2))), this.still ? -1 : ((t * 9) % 26) - 4);
      else drawCup(c, s.m, x + (s.m === 'silver' ? -24 : 11), y - 13);
    });
    this.person(c, 4, POD_W - 16, FLOOR + 3, blink || Math.floor(t * 1.9) % 2);
    for (const b of this.bits) {
      b.y += b.vy * dt; b.x += (b.vx + Math.sin(t * 3 + b.ph) * 14) * dt;
      if (b.y > POD_H && t < 7) { b.y = -4; b.x = Math.random() * POD_W - 10; }
      const f = Math.abs(Math.sin(t * 6 + b.ph));
      r(c, b.x, b.y, 2, f > 0.5 ? 3 : 1, b.c);
    }
  }
}
