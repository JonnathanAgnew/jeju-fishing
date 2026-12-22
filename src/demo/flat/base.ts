// Shared plumbing for the three Option A scenes: texture cache, camera, parallax, particles, hit spots.
import Phaser from 'phaser';
import type { DemoCtx, DemoEvent } from '../shared/stage';
import { type Canvas, fromRows, glow, makeCanvas, puff } from '../shared/sprites';
import { look } from './pipelines';

export const MID = 320; // world x at the middle of the view
export const VIEW_H = 270;

export interface Spot { id: string; x: number; y: number; w: number; h: number; hit(): void }
export type Img = Phaser.GameObjects.Image;

interface Mote { img: Img; vx: number; vy: number; life: number; max: number; wob: number; grow: number; alpha: number; g: number }

export abstract class FlatScene extends Phaser.Scene {
  ctx!: DemoCtx;
  t = 0;
  spots: Spot[] = [];
  protected baseX = 0;
  protected scrollY = 0;
  protected sway = 0; // how far the camera itself drifts with the mouse
  private par: { o: Img; k: number; x: number; y: number }[] = [];
  private motes: Mote[] = [];
  private free: Mote[] = [];

  init(): void {
    this.ctx = this.registry.get('ctx') as DemoCtx;
    this.t = 0; this.spots = []; this.par = []; this.motes = []; this.free = []; this.scrollY = 0;
  }

  create(): void {
    this.tex('px', () => makeCanvas(1, 1, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 1, 1); }));
    this.tex('glow', () => glow(128, 2), true);
    this.tex('puff', () => puff(5), true);
    this.tex('puff2', () => puff(11), true);
    this.tex('bubble', () => fromRows(['.www.', 'w...w', 'w.W.w', 'w...w', '.www.'], { w: 0x9fe6f0, W: 0xffffff }));
    const cam = this.cameras.main;
    cam.setOrigin(0, 0).setPostPipeline('HD2D');
    this.layout();
    this.build();
    this.placeCamera(0);
  }

  protected abstract build(): void;
  protected abstract frame(dt: number): void;
  onEvent(_e: DemoEvent): void { /* scenes override */ }

  layout(): void {
    const w = this.scale.width, h = this.scale.height;
    const z = h / VIEW_H;
    this.cameras.main.setSize(w, h).setZoom(z);
    this.baseX = MID - w / z / 2;
  }
  get viewW(): number { return this.scale.width / (this.scale.height / VIEW_H); }

  private placeCamera(dt: number): void {
    void dt;
    const cam = this.cameras.main;
    cam.scrollX = this.baseX + this.ctx.look.x * this.sway;
    cam.scrollY = this.scrollY;
    for (const p of this.par) p.o.setPosition(p.x + this.ctx.look.x * p.k, p.y);
    look.view = [cam.scrollX, cam.scrollY, this.viewW, VIEW_H];
    look.time = this.t;
  }

  update(_now: number, ms: number): void {
    const dt = Math.min(0.05, ms / 1000);
    this.t += dt;
    this.ctx.tick(dt);
    this.frame(dt);
    this.stepMotes(dt);
    this.placeCamera(dt);
  }

  // ---------- drawing helpers ----------
  tex(key: string, make: () => Canvas, smooth = false): string {
    if (!this.textures.exists(key)) {
      const t = this.textures.addCanvas(key, make())!;
      t.setFilter(smooth ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST);
    }
    return key;
  }
  pic(key: string, x: number, y: number, depth: number, ox = 0, oy = 0): Img {
    return this.add.image(x, y, key).setOrigin(ox, oy).setDepth(depth);
  }
  /** Shift an image against the mouse; positive k = nearer than the action. */
  parallax(o: Img, k: number): Img { this.par.push({ o, k: -k, x: o.x, y: o.y }); return o; }
  halo(x: number, y: number, r: number, color: number, alpha: number, depth: number): Img {
    return this.pic('glow', x, y, depth, 0.5, 0.5).setDisplaySize(r * 2, r * 2).setTint(color).setAlpha(alpha).setBlendMode(Phaser.BlendModes.ADD);
  }

  // ---------- particles ----------
  mote(key: string, x: number, y: number, o: { vx?: number; vy?: number; life: number; size?: number; color?: number; add?: boolean; wob?: number; grow?: number; alpha?: number; g?: number; depth?: number; spin?: number }): void {
    if (this.motes.length > 260) return;
    const m = this.free.pop() ?? { img: this.add.image(0, 0, key), vx: 0, vy: 0, life: 0, max: 1, wob: 0, grow: 0, alpha: 1, g: 0 };
    m.img.setTexture(key).setPosition(x, y).setVisible(true).setScale(o.size ?? 1).setTint(o.color ?? 0xffffff).setAlpha(0)
      .setBlendMode(o.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL).setDepth(o.depth ?? 50).setRotation(o.spin ?? 0);
    m.vx = o.vx ?? 0; m.vy = o.vy ?? 0; m.life = m.max = o.life; m.wob = o.wob ?? 0; m.grow = o.grow ?? 0; m.alpha = o.alpha ?? 1; m.g = o.g ?? 0;
    this.motes.push(m);
  }
  private stepMotes(dt: number): void {
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.life -= dt;
      if (m.life <= 0) { m.img.setVisible(false); this.free.push(m); this.motes.splice(i, 1); continue; }
      const k = 1 - m.life / m.max;
      m.vy += m.g * dt;
      m.img.x += (m.vx + Math.sin(this.t * 2.2 + m.max * 40) * m.wob) * dt;
      m.img.y += m.vy * dt;
      m.img.setScale(m.img.scaleX + m.grow * dt).setAlpha(m.alpha * Math.min(1, k * 6) * Math.min(1, (1 - k) * 2.2));
    }
  }
}
