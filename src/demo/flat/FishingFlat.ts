// Option A fishing: one tall slice of sea. The shader adds caustics, sunbeams and depth falloff.
import type Phaser from 'phaser';
import { blurred, coastline, coral, kelp, seaColumn, seaFloor, SURFACE, trenchWalls, W } from '../shared/backdrops';
import { boat, type BoatArt, fish as fishArt, fromRows, lanternfish, person, PLAYER, ROD_COLORS } from '../shared/sprites';
import { SEA, type SwimFish } from '../shared/sims';
import type { DemoEvent } from '../shared/stage';
import { FlatScene, type Img, MID, VIEW_H } from './base';
import { look } from './pipelines';
import { SPRITE_DENSITY } from '../../ui/hires';

const FLOOR = SURFACE + SEA.depth + 46;

export class FishingFlat extends FlatScene {
  private fishImg = new Map<SwimFish, Img>();
  private lureGlow!: Img;
  private lureHalo!: Img;
  private hookImg!: Img;
  private line!: Phaser.GameObjects.Graphics;
  private foam!: Phaser.GameObjects.Graphics;
  private rig!: Phaser.GameObjects.Container;
  private art!: BoatArt;
  private weeds: Img[] = [];
  private flying: { img: Img; t: number; x: number }[] = [];
  private cy = 0;
  constructor() { super('fishing'); }

  protected build(): void {
    this.fishImg.clear(); this.weeds = []; this.flying = []; this.cy = 0;
    this.sway = 5;
    look.ambient = 0xf2f4f6; look.surface = SURFACE; look.bloom = 0.55; look.threshold = 0.84; look.sat = 1.14; look.lights = [];
    const depth = FLOOR - SURFACE;
    this.pic(this.tex('f-sea', () => seaColumn(depth), true), -10, 0, 0).setDisplaySize(W + 20, FLOOR);
    this.parallax(this.pic(this.tex('f-coast', () => blurred(coastline(), 1), true), -10, 0, 1).setDisplaySize(W + 20, SURFACE), -5);
    this.pic(this.tex('f-far', () => blurred(trenchWalls(depth, 118, ['#123a5c', '#174a6e', '#1f5a80'], 3), 3), true), 0, SURFACE + 60, 2).setAlpha(0.5).setScrollFactor(1, 0.86).setName('far');
    this.pic(this.tex('f-mid', () => blurred(trenchWalls(depth, 82, ['#0f2a48', '#1b3f60', '#28587a'], 8), 1), true), 0, SURFACE + 16, 3).setAlpha(0.8);
    this.pic(this.tex('f-wall', () => trenchWalls(depth, 40, ['#141424', '#363850', '#565a78'], 12)), 0, SURFACE + 6, 6);
    this.pic(this.tex('f-floor', seaFloor), 0, FLOOR - 58, 6);
    for (let i = 0; i < 12; i++) {
      const left = i % 2 === 0;
      const y = SURFACE + 90 + i * 42;
      this.pic(this.tex(`coral-${i % 3}`, () => coral(i % 3)), left ? 62 + (i * 7) % 16 : W - 62 - (i * 5) % 16, y, 7, 0.5, 1).setRotation(left ? 0.9 : -0.9);
    }
    for (let i = 0; i < 9; i++) {
      const x = i < 5 ? 70 + i * 24 : 470 + (i - 5) * 28;
      this.weeds.push(this.pic(this.tex(`kelp-${i % 3}`, () => kelp(86 + (i % 3) * 14, i % 3)), x, FLOOR - 20, 5 + (i % 2) * 2, 0.5, 1).setTint(0x8fb0d8));
    }
    for (const x of [30, 606]) this.parallax(this.pic(this.tex('kelp-near', () => blurred(kelp(140, 2), 1), true), x, SURFACE + 170, 30, 0.5, 0.5).setScale(2.4).setTint(0x18455a), 16);

    for (const f of this.ctx.fishing.fish) {
      const key = this.tex(`fish-${f.id}`, () => (f.id === 'lanternfish' ? lanternfish() : fishArt(f.id)));
      this.fishImg.set(f, this.pic(key, 0, 0, 12, 0.5, 0.5));
    }
    this.lureGlow = this.pic(this.tex('lantern-glow', () => lanternfish(true)), 0, 0, 13, 0.5, 0.5).setBlendMode('ADD');
    this.lureHalo = this.halo(0, 0, 62, 0x58e8e0, 0.3, 11);

    this.line = this.add.graphics().setDepth(14);
    this.hookImg = this.pic(this.tex('hook', () => fromRows(['..kk.', '.kwk.', '.kwk.', 'kkwk.', 'wkwk.', 'wwwk.', 'kkk..'], { k: 0x141020, w: 0xf4f7fb })), 0, 0, 15, 0.6, 0.1);
    this.rig = this.add.container(MID, SURFACE).setDepth(9);
    this.foam = this.add.graphics().setDepth(10);
    this.refit();
  }
  private refit(): void {
    this.rig.removeAll(true);
    this.art = boat(this.ctx.gear.boat);
    const hull = this.add.image(0, 0, this.tex(`boat-${this.ctx.gear.boat}`, () => this.art.canvas)).setOrigin(0.5, this.art.waterRow / this.art.h);
    const rider = this.add.image(this.art.seat.x, this.art.seat.y, this.tex('p-sit', () => person(PLAYER, 'sit'))).setOrigin(0.5, 0.9).setScale(1 / SPRITE_DENSITY);
    this.rig.add([rider, hull]);
  }
  override onEvent(e: DemoEvent): void {
    if (e.type === 'cast' || e.type === 'land' || e.type === 'home') this.splash(MID + (e.type === 'cast' ? 0 : this.ctx.fishing.hook.x), e.type === 'land' ? 26 : 12);
    if (e.type === 'bite' && e.fish) for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28; this.mote('px', MID + e.fish.x, SURFACE + e.fish.y, { vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, life: 0.5, size: 2, color: 0xffe9a0, add: true, depth: 20 }); }
    if (e.type === 'land' && e.fish) this.flying.push({ img: this.pic(`fish-${e.fish.id}`, 0, 0, 16, 0.5, 0.5), t: 0, x: MID + this.ctx.fishing.hook.x });
  }
  private splash(x: number, n: number): void {
    for (let i = 0; i < n; i++) this.mote('px', x + (Math.random() - 0.5) * 12, SURFACE, { vx: (Math.random() - 0.5) * 70, vy: -40 - Math.random() * 70, g: 220, life: 0.75, size: 1 + (i % 2), color: i % 3 ? 0xeaf9ff : 0x9fe6f0, depth: 20 });
  }

  protected frame(dt: number): void {
    const sim = this.ctx.fishing, t = this.t, h = sim.hook;
    const hx = MID + h.x, hy = SURFACE + h.y;
    // Camera leads the hook a little in the direction it is travelling.
    const want = sim.state === 'idle' ? 0 : Math.max(0, Math.min(FLOOR - VIEW_H, hy - VIEW_H * (sim.state === 'sink' ? 0.44 : 0.56)));
    this.cy += (want - this.cy) * Math.min(1, dt * 4.5);
    this.scrollY = this.cy;

    const bob = Math.sin(t * 1.5) * 1.6;
    const tip = this.art.rodTip, base = this.art.rodBase;
    this.rig.setPosition(MID - tip.x, SURFACE + bob).setRotation(Math.sin(t * 1.2) * 0.018);
    const bx = this.rig.x + base.x, by = this.rig.y + base.y;
    const bend = sim.onHook ? 5 + Math.sin(t * 17) * 1.5 : sim.state === 'reel' ? 1.5 : 0;
    const tx = this.rig.x + tip.x, ty = this.rig.y + tip.y + bend;
    this.line.clear();
    for (const [w, c] of [[3, 0x141020], [1.4, ROD_COLORS[this.ctx.gear.rod - 1]]]) {
      this.line.lineStyle(w, c).beginPath().moveTo(bx, by);
      for (let i = 1; i <= 8; i++) { const u = i / 8; this.line.lineTo(bx + (tx - bx) * u, by + (ty - by) * u - Math.sin(u * Math.PI * 0.6) * (3 - bend * 0.4)); }
      this.line.strokePath();
    }
    this.line.lineStyle(0.7, 0xeaf4ef, 0.85).beginPath().moveTo(tx, ty);
    for (let i = 1; i <= 16; i++) { const u = i / 16; this.line.lineTo(tx + (hx - tx) * u * u, ty + (hy - ty) * u); }
    this.line.strokePath();
    this.hookImg.setPosition(hx, hy).setVisible(!sim.onHook);

    for (const [f, img] of this.fishImg) {
      img.setVisible(f.away <= 0);
      if (f.hooked) img.setPosition(MID + f.x, SURFACE + f.y + img.width * 0.42).setFlipX(false).setRotation(-Math.PI / 2 + Math.sin(t * 15) * 0.22);
      else img.setPosition(MID + f.x, SURFACE + f.y).setFlipX(f.vx < 0).setRotation(Math.cos(t * 1.1 + f.phase) * 0.05).setScale(1 - 0.035 * Math.abs(Math.sin(t * 7 + f.phase)), 1);
      if (f.id === 'lanternfish') {
        const p = 0.75 + Math.sin(t * 2.4) * 0.25;
        this.lureGlow.setVisible(img.visible).setPosition(img.x, img.y).setRotation(img.rotation).setFlipX(img.flipX).setScale(img.scaleX, 1).setAlpha(p);
        const ax = (f.hooked ? 0 : 18 * (img.flipX ? -1 : 1)), ay = f.hooked ? -18 : -10;
        this.lureHalo.setVisible(img.visible).setPosition(img.x + ax, img.y + ay).setAlpha(0.26 * p);
        look.lights = img.visible ? [{ x: img.x + ax, y: img.y + ay, r: 120, s: 1.5 * p, color: 0xffd07a }, { x: img.x, y: img.y, r: 150, s: 0.9 * p, color: 0x50f0e8 }] : [];
      }
    }
    for (const x of [232, 300, 402]) look.lights.push({ x, y: FLOOR - 44, r: 52, s: 1.1 + Math.sin(t * 5 + x) * 0.2, color: 0xff7a3a });
    this.weeds.forEach((w, i) => w.setRotation(Math.sin(t * 0.9 + i) * 0.07));
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]; f.t += dt / 0.6;
      const u = Math.min(1, f.t), ex = this.rig.x + this.art.seat.x;
      f.img.setPosition(f.x + (ex - f.x) * u, SURFACE - 4 - Math.sin(u * Math.PI) * 42).setRotation(u * -5);
      if (u >= 1) { f.img.destroy(); this.flying.splice(i, 1); }
    }
    // Surface: a bright lip with moving foam
    this.foam.clear();
    for (let x = 0; x < W; x += 2) {
      const y = SURFACE + Math.sin(x * 0.045 + t * 1.6) * 1.2 + Math.sin(x * 0.11 - t * 1.1) * 0.8;
      this.foam.fillStyle(0xc8fff4, 0.85).fillRect(x, y, 2, 1);
      if (Math.sin(x * 0.23 + t * 0.9) + Math.sin(x * 0.071 - t * 0.7) > 0.9) this.foam.fillStyle(0xffffff, 0.9).fillRect(x, y - 1, 2, 2);
    }

    const left = this.cameras.main.scrollX;
    if (Math.random() < dt * 5) this.mote('bubble', left + Math.random() * this.viewW, Math.max(SURFACE + 60, this.cy + 200 + Math.random() * 60), { vy: -26 - Math.random() * 18, wob: 14, life: 3, size: 0.6 + Math.random() * 0.7, alpha: 0.5, depth: 13 });
    if (sim.state === 'sink' && h.y > 14 && Math.random() < dt * 14) this.mote('bubble', hx + Math.random() * 6 - 3, hy, { vy: -40, wob: 18, life: 1.2, size: 0.5 + Math.random() * 0.5, alpha: 0.8, depth: 13 });
    const deep = this.cy / (FLOOR - VIEW_H);
    if (Math.random() < dt * (3 + deep * 16)) this.mote('px', left + Math.random() * this.viewW, this.cy + Math.random() * VIEW_H + 10, { vy: -4 - Math.random() * 6, wob: 6, life: 3.4, size: 1 + Math.random() * 0.8, color: deep > 0.5 ? (Math.random() < 0.7 ? 0x5ef0ff : 0x9a7aff) : 0xe8fff0, alpha: 0.3 + deep * 0.6, add: true, depth: 13 });
  }
}
