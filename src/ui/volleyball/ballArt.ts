// The ball, where it will come down, and the ring that says when to hit it. Also the ball's little icon and the cup, which
// the match card and the Harbor use.
import type Phaser from 'phaser';
import { BALLS, HIT, type BallDef } from '../../config/volleyballData';
import type { Grade, VolleyMatch } from '../../systems/Volleyball';
import { mix, ramp } from '../avatar/color';
import { Px } from '../hallabong/px';
import { asHud } from '../hud';
import { addHiResTexture } from '../hires';
import { dither } from '../paint/pixels';
import { GROUND, toWorld, upTo } from './court';

const INK = 0x2a1838;
const TURNS = 8;
/** Pixels across the ball on its own canvas, at two to a world pixel. */
const BALL_PX = 30;

/** One ball of `size` pixels, `turn` 0..1 of a full spin, lit from above on the sea side. */
function paintBall(def: BallDef, size: number, turn: number): Px {
  const p = new Px(size, size), r = size / 2 - 1, c = size / 2 - 0.5, a = turn * Math.PI * 2;
  const tones = [def.a, def.b, def.c].map((v) => ramp(v));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x - c) / r, dy = (y - c) / r, d = Math.hypot(dx, dy);
    if (d > 1) continue;
    // Six curved panels, with a seam wherever two meet.
    const u = Math.atan2(dy, dx) - a + d * d * 0.9, k = ((u / (Math.PI * 2)) % 1 + 1) % 1 * 6, seam = Math.min(k % 1, 1 - (k % 1)) * d * r;
    const light = 0.62 - dy * 0.42 + dx * 0.18 - d * d * 0.22 + dither(x, y) * 0.25, tone = tones[Math.floor(k) % 3];
    p.set(x, y, seam < 0.62 && d > 0.2 ? mix(tone[0], INK, 0.35) : tone[light > 0.8 ? 3 : light > 0.36 ? 2 : light > 0.12 ? 1 : 0]);
  }
  p.outline(INK);
  return p;
}
function ballSheet(scene: Phaser.Scene, i: number): string[] {
  return Array.from({ length: TURNS }, (_, f) => {
    const key = `volley-ball-${i}-${f}`;
    if (!scene.textures.exists(key)) addHiResTexture(scene, key, paintBall(BALLS[i], BALL_PX, f / TURNS).canvas());
    return key;
  });
}

/** A design at 24x24, for buttons and the match card. */
export const ballIcon = (i: number): HTMLCanvasElement => paintBall(BALLS[i] ?? BALLS[0], 24, 0.06).canvas();

/** 3x5 numbers for the plate, as rows of bits. */
const NUMBERS = [[7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 3, 1, 7], [5, 5, 7, 1, 1], [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 2, 2, 2], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7]];

export const TROPHY = { w: 28, h: 36 } as const;
/** The champions' cup: a gold volleyball held in two hands, with the number of titles on its plate. */
export function trophyCanvas(titles: number): HTMLCanvasElement {
  const p = new Px(TROPHY.w, TROPHY.h), g = ramp(0xf0b030), wood = ramp(0x8a4a34), shine = 0xfff4b8;
  const r = 7.4, cx = 13.5, cy = 9;
  for (let y = 1; y < 18; y++) for (let x = 5; x < 23; x++) {
    const dx = (x - cx) / r, dy = (y - cy) / r, d = Math.hypot(dx, dy);
    if (d > 1) continue;
    const k = ((Math.atan2(dy, dx) + d * d * 0.9 + 6.6) / (Math.PI * 2)) * 6, seam = Math.min(k % 1, 1 - (k % 1)) * d * r, light = 0.6 - dy * 0.45 - dx * 0.35 + dither(x, y) * 0.25;
    p.set(x, y, seam < 0.6 && d > 0.2 ? g[0] : light > 0.95 ? shine : g[light > 0.66 ? 3 : light > 0.3 ? 2 : 1]);
  }
  // Two hands rise from the stem and cup the ball.
  for (const s of [-1, 1]) for (let i = 0; i <= 12; i++) { const y = 21 - i, x = cx + s * (2 + Math.sin((i / 12) * 1.75) * 7.4); p.rect(Math.round(x - (s > 0 ? 0 : 1)), y, 2, 1, s < 0 ? g[3] : g[1]); if (i % 4 === 1) p.set(Math.round(x), y, g[2]); }
  p.rect(11, 20, 6, 2, g[2]); p.rect(12, 22, 4, 2, g[1]); p.rect(12, 22, 1, 2, g[3]); p.rect(10, 24, 8, 1, g[3]); p.rect(10, 25, 8, 1, g[1]);
  p.rect(6, 26, 16, 8, wood[2]); p.rect(6, 26, 16, 1, wood[3]); p.rect(20, 27, 2, 7, wood[1]); p.rect(5, 33, 18, 2, wood[1]); p.rect(5, 33, 18, 1, wood[2]);
  const text = String(Math.min(999, titles)), w = text.length * 4 - 1, left = Math.round(14 - w / 2);
  p.rect(Math.min(8, left - 1), 27, Math.max(12, w + 2), 6, g[3]);
  [...text].forEach((ch, i) => NUMBERS[Number(ch)].forEach((bits, y) => { for (let x = 0; x < 3; x++) if (bits & (4 >> x)) p.set(left + i * 4 + x, 27 + y, INK); }));
  p.outline(INK);
  return p.canvas();
}

const RING = { from: 46, to: 11, flat: 0.34 };
const TONE = { wait: 0xffffff, good: 0x8dff7a, perfect: 0xffd93a, late: 0xff7a5a };
interface Bit { x: number; y: number; vx: number; vy: number; life: number; c: number; s: number }

export class BallView {
  private ball: Phaser.GameObjects.Image;
  private shade: Phaser.GameObjects.Graphics;
  private ring: Phaser.GameObjects.Graphics;
  private fx: Phaser.GameObjects.Graphics;
  private keys: string[];
  private spin = 0;
  private bits: Bit[] = [];
  private waves: { x: number; y: number; u: number; c: number; flat: boolean }[] = [];
  private trail: { x: number; y: number }[] = [];

  constructor(private scene: Phaser.Scene, design: number) {
    this.keys = ballSheet(scene, design);
    this.shade = scene.add.graphics().setDepth(3);
    this.ring = asHud(scene.add.graphics().setDepth(3.1));
    this.fx = scene.add.graphics().setDepth(23);
    this.ball = scene.add.image(0, 0, this.keys[0]).setDepth(22);
  }

  setDesign(i: number): void { this.keys = ballSheet(this.scene, i); }

  update(m: VolleyMatch, _t: number, dt: number): void {
    const at = m.ballAt(), b = m.ball, x = toWorld(at.x), y = upTo(at.up), pace = b ? Math.abs(b.to.x - b.from.x) / b.time : 0;
    if (b && m.phase === 'rally') this.spin += dt * (0.7 + pace / 110) * (b.to.x < b.from.x ? -1 : 1);
    this.ball.setPosition(Math.round(x * 2) / 2, Math.round(y * 2) / 2).setTexture(this.keys[((Math.floor(this.spin * TURNS) % TURNS) + TURNS) % TURNS]);
    // A fast ball leaves a streak.
    this.trail = b?.shot === 'spike' && m.phase === 'rally' ? [...this.trail, { x, y }].slice(-7) : [];
    this.shadow(m, x, at.up);
    this.drawRing(m);
    this.drawFx(dt);
  }

  /** One flat ellipse in whole pixels. */
  private oval(g: Phaser.GameObjects.Graphics, x: number, rx: number, ry: number, c: number, a: number): void {
    g.fillStyle(c, a);
    for (let j = -Math.floor(ry); j <= ry; j++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j / (ry + 0.4)) ** 2))); if (w > 0) g.fillRect(Math.round(x) - w, GROUND + j, w * 2, 1); }
  }

  /** Where it will land, and a fainter spot right under it while it's on its way. */
  private shadow(m: VolleyMatch, x: number, up: number): void {
    const g = this.shade.clear(), b = m.ball;
    if (b && m.phase === 'rally') {
      const near = Math.min(1, b.t / b.time), land = toWorld(b.to.x);
      this.oval(g, land, 10, 3, 0x3a1444, 0.34 + near * 0.3);
      if (!m.yours) this.oval(g, land, 6, 1, 0x3a1444, 0.25);
    }
    this.oval(g, x, Math.max(3, 7 - up / 40), 2, 0x3a1444, b && m.phase === 'rally' ? 0.16 : 0.4);
  }

  /** Closes on the shadow, and meets its edge at the moment to hit. */
  private drawRing(m: VolleyMatch): void {
    const g = this.ring.clear(), b = m.ball;
    if (!b || !m.yours || m.phase !== 'rally') return;
    const left = m.closing, late = Math.abs(left), x = toWorld(b.to.x);
    const c = late <= HIT.perfect ? TONE.perfect : late <= HIT.good ? TONE.good : left < 0 ? TONE.late : TONE.wait;
    const r = RING.to + (RING.from - RING.to) * Math.max(-0.12, left / b.time), fade = Math.min(1, b.t / 0.12);
    const hoop = (rx: number, w: number, col: number, a: number) => {
      const ry = rx * RING.flat, n = Math.ceil(rx * 7);
      g.fillStyle(col, a);
      const done = new Set<number>();
      for (let i = 0; i < n; i++) {
        const u = (i / n) * Math.PI * 2, px = Math.round(x + Math.cos(u) * rx), py = Math.round(GROUND + Math.sin(u) * ry), id = py * 1000 + px;
        if (done.has(id)) continue;
        done.add(id); g.fillRect(px - (w >> 1), py - (w >> 1), w, w);
      }
    };
    // The target it closes on, then the ring itself over a dark edge, so it reads on pale sand.
    hoop(RING.to, 1, 0xffffff, 0.9 * fade);
    hoop(r, 4, INK, 0.5 * fade); hoop(r, 2, c, fade);
    if (late <= HIT.good) this.oval(g, x, 9, 2, c, 0.6);
  }

  /** The hit itself: a flash where the ball was, brighter for a better one. */
  burst(x: number, up: number, grade: Grade): void {
    const n = { perfect: 22, good: 12, loose: 6, miss: 0 }[grade], c = grade === 'perfect' ? TONE.perfect : grade === 'good' ? TONE.good : 0xffffff, px = toWorld(x), py = upTo(up);
    if (n) this.waves.push({ x: px, y: py, u: 0, c, flat: false });
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, v = 50 + Math.random() * 70; this.bits.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.42, c: i % 3 ? c : 0xffffff, s: i % 2 ? 1 : 2 }); }
  }

  /** The ball, or a diver, throws up sand. */
  sand(x: number): void {
    const px = toWorld(x);
    this.waves.push({ x: px, y: GROUND, u: 0, c: 0xfff0dc, flat: true });
    for (let i = 0; i < 24; i++) this.bits.push({ x: px + (Math.random() - 0.5) * 12, y: GROUND, vx: (Math.random() - 0.5) * 110, vy: -40 - Math.random() * 90, life: 0.6, c: [0xffe0bc, 0xf2b898, 0xd89088, 0xfff4e0][i % 4], s: i % 3 ? 2 : 1 });
  }

  private drawFx(dt: number): void {
    const g = this.fx.clear();
    this.trail.forEach((p, i) => g.fillStyle(0xfff2cc, 0.08 + i * 0.05).fillRect(Math.round(p.x) - 3, Math.round(p.y) - 3, 6, 6));
    for (const w of this.waves) {
      w.u += dt / 0.3;
      const r = 6 + w.u * 20, n = Math.ceil(r * 5);
      for (let i = 0; i < n && w.u < 1; i++) { const a = (i / n) * Math.PI * 2; g.fillStyle(w.c, 1 - w.u).fillRect(Math.round(w.x + Math.cos(a) * r), Math.round(w.y + Math.sin(a) * r * (w.flat ? RING.flat : 1)), 2, w.flat ? 1 : 2); }
    }
    this.waves = this.waves.filter((w) => w.u < 1);
    for (const p of this.bits) {
      p.life -= dt; p.vy += 260 * dt; p.x += p.vx * dt; p.y = Math.min(GROUND + 6, p.y + p.vy * dt);
      if (p.life > 0) g.fillStyle(p.c, Math.min(1, p.life * 4)).fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    this.bits = this.bits.filter((p) => p.life > 0);
  }
}
