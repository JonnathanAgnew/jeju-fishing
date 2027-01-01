// Option A harbor: sunset pier, side on. Lanterns light the art, and the water mirrors everything above it.
import type Phaser from 'phaser';
import { blurred, harborSky, headland, pierSide, shackFront, vignetteReeds, W } from '../shared/backdrops';
import { boat, cat, type CatFrame, citrusTree, heart, lantern, person, pineTree, PLAYER, stoneGrandfather } from '../shared/sprites';
import type { DemoEvent } from '../shared/stage';
import { FlatScene, type Img } from './base';
import { look, water } from './pipelines';
import { SPRITE_DENSITY } from '../../ui/hires';

const WATER = 208;
const DECK = 179;

export class HarborFlat extends FlatScene {
  private mirror!: Phaser.GameObjects.Layer;
  private twins: { src: Img; twin: Img }[] = [];
  private lamps: { img: Img; halo: Img; x: number; y: number }[] = [];
  private cats: { kind: 'tom' | 'queen'; img: Img; happy: number }[] = [];
  private boatImg!: Img;
  private rider!: Img;
  private wires!: Phaser.GameObjects.Graphics;
  constructor() { super('harbor'); }

  protected build(): void {
    this.twins = []; this.lamps = []; this.cats = [];
    this.sway = 7;
    look.ambient = 0xc4aebe; look.surface = 1e6; look.bloom = 0.5; look.threshold = 0.8; look.sat = 1.12;
    Object.assign(water, { horizon: 128, bottom: 270, line: WATER, x: 250, strength: 1, tint: 0xffc27a });

    this.parallax(this.pic(this.tex('h-sky', () => blurred(harborSky(), 1), true), -10, 0, 0).setDisplaySize(W + 20, 270), -6);
    this.mirror = this.add.layer().setDepth(1);
    this.mirror.setPostPipeline('Ripple');

    // Left headland with trees and the stone grandfather
    this.reflect(this.pic(this.tex('h-pine', () => pineTree()), 92, 160, 3, 0.5, 1));
    this.reflect(this.pic(this.tex('h-land', () => headland(206, 62)), -6, 148, 4));
    this.reflect(this.pic(this.tex('h-citrus', () => citrusTree(2)), 38, 164, 5, 0.5, 1));
    this.reflect(this.pic(this.tex('h-stone', () => stoneGrandfather()), 128, 178, 5, 0.5, 1));

    // Pier and shack
    this.reflect(this.pic(this.tex('h-pine2', () => pineTree(7)), 606, DECK + 2, 3, 0.5, 1));
    this.reflect(this.pic(this.tex('h-pier', () => pierSide(330, 38)), 316, DECK, 4));
    this.reflect(this.pic(this.tex('h-shack', () => shackFront()), 398, DECK + 2, 5, 0, 1));
    this.reflect(this.pic(this.tex('h-citrus2', () => citrusTree(5)), 586, DECK + 2, 6, 0.5, 1));
    const post = this.add.graphics().setDepth(5);
    post.fillStyle(0x1c1218).fillRect(327, 102, 6, 78).fillStyle(0x8a5c44).fillRect(328, 103, 4, 77).fillStyle(0xc08a5a).fillRect(328, 103, 1, 77);
    this.wires = this.add.graphics().setDepth(6);
    for (let i = 0; i < 5; i++) {
      const u = (i + 0.5) / 5;
      const x = 330 + u * 96, y = 104 + Math.sin(Math.PI * u) * 16 - u * 6;
      const img = this.reflect(this.pic(this.tex('lantern', lantern), x, y, 8, 0.5, 0));
      this.lamps.push({ img, x, y, halo: this.halo(x, y + 7, 30, 0xffa040, 0.32, 9) });
    }
    this.halo(477, 146, 74, 0xff9a3a, 0.24, 9);

    // The player's boat, player and cats
    this.boatImg = this.reflect(this.pic('px', 284, WATER, 7, 0.5, 1));
    this.rider = this.reflect(this.pic(this.tex('p-idle0', () => person(PLAYER, 'idle0')), 384, DECK + 2, 7, 0.5, 1).setScale(1 / SPRITE_DENSITY));
    for (const [k, i] of [['idle1', 1], ['blink', 2]] as const) this.tex(`p-${k}`, () => person(PLAYER, k)), void i;
    this.tex('heart', heart);
    for (const kind of ['tom', 'queen'] as const) {
      for (const f of ['sit', 'blink', 'happy', 'flick'] as CatFrame[]) this.tex(`${kind}-${f}`, () => cat(kind, f));
      const x = kind === 'tom' ? 349 : 408;
      const img = this.reflect(this.pic(`${kind}-sit`, x, DECK + 2, 8, 0.5, 1));
      const c = { kind, img, happy: 0 };
      this.cats.push(c);
      this.spots.push({ id: kind, x: x - 11, y: DECK - 20, w: 22, h: 24, hit: () => this.pet(c) });
    }
    this.refit();
    this.spots.push({ id: 'boat', x: 236, y: 160, w: 78, h: 58, hit: () => this.ctx.go('fishing') });
    this.spots.push({ id: 'shack', x: 418, y: 92, w: 150, h: 88, hit: () => this.ctx.go('grill') });
    this.parallax(this.pic(this.tex('h-reeds', () => blurred(vignetteReeds(), 2), true), -20, 200, 40).setDisplaySize(W + 40, 84), 22);
  }

  private reflect(src: Img): Img {
    const twin = this.add.image(0, 0, src.texture.key).setFlipY(true).setTint(0xb48aa8);
    this.mirror.add(twin);
    this.twins.push({ src, twin });
    return src;
  }
  private refit(): void {
    const lv = this.ctx.gear.boat;
    const b = boat(lv);
    this.boatImg.setTexture(this.tex(`boat-${lv}`, () => b.canvas)).setOrigin(0.5, b.waterRow / b.h);
  }
  private pet(c: { kind: 'tom' | 'queen'; img: Img; happy: number }): void {
    c.happy = 1.8;
    for (let i = 0; i < 4; i++) this.mote('heart', c.img.x - 8 + i * 5, c.img.y - 16, { vx: (i - 1.5) * 5, vy: -22 - i * 3, life: 1.3, wob: 7, depth: 30 });
    this.ctx.emit({ type: 'pet', cat: c.kind });
  }
  override onEvent(e: DemoEvent): void {
    if (e.type !== 'gear') return;
    this.refit();
    for (let i = 0; i < 26; i++) this.mote('px', 284 + (Math.random() - 0.5) * 80, WATER - Math.random() * 6, { vx: (Math.random() - 0.5) * 50, vy: -30 - Math.random() * 50, g: 130, life: 0.8, size: 1 + (i % 2), color: i % 3 ? 0xffe6a8 : 0x9fe6f0, add: true });
  }

  protected frame(dt: number): void {
    const t = this.t;
    this.boatImg.setPosition(284 + Math.sin(t * 0.5) * 2, WATER + Math.sin(t * 1.4) * 1.4).setRotation(Math.sin(t * 1.1) * 0.02);
    this.rider.setTexture(t % 3.7 < 0.13 ? 'p-blink' : Math.floor(t * 1.8) % 2 ? 'p-idle1' : 'p-idle0');
    this.cats.forEach((c, i) => {
      c.happy = Math.max(0, c.happy - dt);
      const p = (t + i * 1.9) % 5.3;
      c.img.setTexture(`${c.kind}-${c.happy > 0 ? 'happy' : p < 0.14 ? 'blink' : p > 3 && p % 1 < 0.5 ? 'flick' : 'sit'}`);
      c.img.setScale(1, c.happy > 0 ? 1 + Math.sin(t * 16) * 0.03 : 1);
    });
    this.wires.clear().lineStyle(1, 0x2a1824);
    this.wires.beginPath().moveTo(330, 104);
    for (let i = 1; i <= 20; i++) { const u = i / 20; this.wires.lineTo(330 + u * 96, 104 + Math.sin(Math.PI * u) * 16 - u * 6); }
    this.wires.strokePath();
    look.lights = this.lamps.map((l, i) => {
      const f = 0.92 + Math.sin(t * 9 + i * 4) * 0.03 + Math.sin(t * 23 + i) * 0.03;
      l.img.setRotation(Math.sin(t * 1.3 + i * 0.8) * 0.13);
      l.halo.setPosition(l.x - Math.sin(l.img.rotation) * 8, l.y + 7).setAlpha(0.3 * f);
      return { x: l.halo.x, y: l.halo.y, r: 66, s: 0.42 * f, color: 0xffb060 };
    });
    look.lights.push({ x: 477, y: 146, r: 90, s: 0.35, color: 0xffa850 }, { x: 250, y: 118, r: 330, s: 0.3, color: 0xff9a70 });

    if (Math.random() < dt * 9) this.mote('px', 440 + Math.random() * 130, 120 + Math.random() * 50, { vx: -6 - Math.random() * 14, vy: -9 - Math.random() * 14, life: 4.5, size: 1 + Math.random(), color: Math.random() < 0.5 ? 0xff9a3a : 0xffd27a, add: true, wob: 14, depth: 30 });
    if (Math.random() < dt * 5) this.mote('px', this.cameras.main.scrollX + Math.random() * this.viewW, 236, { vx: 5, vy: -11 - Math.random() * 9, life: 6, size: 1.4, color: 0xffb45a, add: true, wob: 12, depth: 30, alpha: 0.8 });

    for (const { src, twin } of this.twins) {
      if (twin.texture !== src.texture) twin.setTexture(src.texture.key);
      twin.setOrigin(src.originX, 1 - src.originY).setPosition(src.x, 2 * WATER - src.y).setRotation(-src.rotation).setAlpha(0.72);
    }
  }
}
