// Option A beach grill: a dark stand lit only by its lanterns, the moon and the coals.
import type Phaser from 'phaser';
import { blurred, coals, grate, grillBody, grillStand, nightSky, signboard, W } from '../shared/backdrops';
import { cat, type CatFrame, DIVER, FILLETS, fillet, fromRows, GUEST, heart, lantern, person, PLAYER, SEAR_STEPS, SEASONINGS, shaker } from '../shared/sprites';
import { FLIP_TIME, searStep } from '../shared/sims';
import type { DemoEvent } from '../shared/stage';
import { FlatScene, type Img, MID } from './base';
import { look, water } from './pipelines';
import { SPRITE_DENSITY } from '../../ui/hires';

const GRATE = 184;
export const SLOT_X = [MID - 68, MID, MID + 68];

export class GrillFlat extends FlatScene {
  private lamps: { img: Img; halo: Img; x: number }[] = [];
  private food: Img[] = [];
  private spots2!: Phaser.GameObjects.Graphics;
  private bed: Img[] = [];
  private bedGlow!: Img;
  private jar!: Img;
  private shake: { slot: number; spice: number; t: number } | null = null;
  private chef!: Img;
  private cats: { kind: 'tom' | 'queen'; img: Img; happy: number }[] = [];
  private plates: { img: Img; t: number; x: number }[] = [];
  constructor() { super('grill'); }

  protected build(): void {
    this.lamps = []; this.food = []; this.bed = []; this.cats = []; this.shake = null; this.plates = [];
    this.sway = 6;
    look.ambient = 0x8078a4; look.surface = 1e6; look.bloom = 0.72; look.threshold = 0.72; look.sat = 1.14;
    Object.assign(water, { horizon: 112, bottom: 172, line: 400, x: 458, strength: 0.8, tint: 0xfff0c8 });
    this.parallax(this.pic(this.tex('g-sky', () => blurred(nightSky(), 1), true), -10, 0, 0).setDisplaySize(W + 20, 270), -7);
    const sea = this.add.layer().setDepth(1);
    sea.add(this.add.image(0, 0, 'glow').setAlpha(0.01));
    sea.setPostPipeline('Ripple');

    this.chef = this.pic(this.tex('p-idle0', () => person(PLAYER, 'idle0')), MID + 4, 167, 3, 0.5, 1).setScale(1 / SPRITE_DENSITY);
    this.tex('p-idle1', () => person(PLAYER, 'idle1')); this.tex('p-blink', () => person(PLAYER, 'blink'));
    this.pic(this.tex('diver', () => person(DIVER, 'idle0')), 206, 167, 3, 0.5, 1).setScale(1 / SPRITE_DENSITY);
    this.pic(this.tex('guest', () => person(GUEST, 'idle0')), 440, 167, 3, 0.5, 1).setScale(1 / SPRITE_DENSITY).setFlipX(true);
    this.pic(this.tex('g-stand', grillStand), 0, 0, 4);
    this.pic(this.tex('g-sign', () => signboard("JAY'S GRILL")), MID, 24, 5, 0.5, 0);
    this.tex('heart', heart);
    for (const kind of ['tom', 'queen'] as const) {
      for (const f of ['sit', 'blink', 'happy', 'flick'] as CatFrame[]) this.tex(`${kind}-${f}`, () => cat(kind, f));
      const img = this.pic(`${kind}-sit`, kind === 'tom' ? 160 : 484, 160, 5, 0.5, 1).setFlipX(kind === 'queen');
      const c = { kind, img, happy: 0 };
      this.cats.push(c);
      this.spots.push({ id: kind, x: img.x - 12, y: 138, w: 24, h: 26, hit: () => {
        c.happy = 1.8; this.ctx.emit({ type: 'pet', cat: kind });
        for (let i = 0; i < 4; i++) this.mote('heart', img.x - 8 + i * 5, 142, { vx: (i - 1.5) * 5, vy: -22, life: 1.3, wob: 7, depth: 40 });
      } });
    }
    [146, 232, 392, 506].forEach((x) => this.lamps.push({ x, img: this.pic(this.tex('lantern', lantern), x, 40, 6, 0.5, 0), halo: this.halo(x, 47, 40, 0xffa040, 0.34, 7) }));

    this.pic(this.tex('g-body', grillBody), MID, GRATE - 4, 8, 0.5, 0);
    for (let i = 0; i < 4; i++) this.bed.push(this.pic(this.tex(`coals-${i}`, () => coals(210, 15, i)), MID, GRATE + 8, 9, 0.5, 0));
    this.bedGlow = this.halo(MID, GRATE + 10, 40, 0xff6a20, 0.4, 10);
    this.pic(this.tex('g-grate', () => grate(216)), MID, GRATE, 11, 0.5, 0);
    for (let k = 0; k < FILLETS.length; k++) for (let s = 0; s < SEAR_STEPS; s++) this.tex(`fil-${k}-${s}`, () => fillet(k, s));
    SLOT_X.forEach((x, i) => {
      this.food.push(this.pic('fil-0-0', x, GRATE - 5, 13, 0.5, 0.5).setVisible(false));
      this.spots.push({ id: `slot${i}`, x: x - 32, y: GRATE - 26, w: 64, h: 50, hit: () => this.ctx.grill.tap(i) });
    });
    this.spots2 = this.add.graphics().setDepth(14);
    SEASONINGS.forEach((s, i) => this.tex(`jar-${i}`, () => shaker(s.color)));
    this.jar = this.pic('jar-0', 0, 0, 20, 0.5, 0.5).setVisible(false);
    this.tex('flame', () => fromRows(['..y..', '.yy..', '.ywy.', 'ywwwy', 'ywwwy', '.yyy.'], { y: 0xff8a2a, w: 0xffe08a }));
  }

  override onEvent(e: DemoEvent): void {
    if (e.type === 'season') this.shake = { slot: e.slot, spice: e.spice!, t: 0 };
    if (e.type === 'flip' || e.type === 'place') this.sparks(e.slot, e.type === 'flip' ? 26 : 12);
    if (e.type === 'serve') { const img = this.food[e.slot]; this.plates.push({ img: this.pic(img.texture.key, img.x, img.y, 16, 0.5, 0.5), t: 0, x: img.x }); }
  }
  private sparks(slot: number, n: number): void {
    for (let i = 0; i < n; i++) this.mote('px', SLOT_X[slot] + (Math.random() - 0.5) * 34, GRATE, { vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 80, g: 60, life: 0.5 + Math.random() * 0.7, size: 1 + (i % 2) * 0.6, color: i % 3 ? 0xffa040 : 0xffe6a0, add: true, depth: 22 });
    for (let i = 0; i < 4; i++) this.smoke(SLOT_X[slot], 0.5);
  }
  private smoke(x: number, a: number): void {
    this.mote(Math.random() < 0.5 ? 'puff' : 'puff2', x + (Math.random() - 0.5) * 26, GRATE - 8, { vx: (Math.random() - 0.35) * 9, vy: -22 - Math.random() * 16, life: 3 + Math.random() * 1.6, size: 0.12, grow: 0.17, alpha: a, wob: 7, color: 0xd8c8d4, depth: 24, spin: Math.random() * 6 });
  }

  protected frame(dt: number): void {
    const t = this.t, g = this.ctx.grill;
    this.chef.setTexture(t % 3.7 < 0.13 ? 'p-blink' : Math.floor(t * 1.8) % 2 ? 'p-idle1' : 'p-idle0');
    this.cats.forEach((c, i) => {
      c.happy = Math.max(0, c.happy - dt);
      const p = (t + i * 1.9) % 5.3;
      c.img.setTexture(`${c.kind}-${c.happy > 0 ? 'happy' : p < 0.14 ? 'blink' : p > 3 && p % 1 < 0.5 ? 'flick' : 'sit'}`);
    });
    look.lights = this.lamps.map((l, i) => {
      const f = 0.94 + Math.sin(t * 9 + i * 4) * 0.03 + Math.sin(t * 23 + i) * 0.03;
      l.img.setRotation(Math.sin(t * 1.2 + i) * 0.1);
      l.halo.setPosition(l.x - Math.sin(l.img.rotation) * 8, 47).setAlpha(0.34 * f);
      return { x: l.halo.x, y: 50, r: 118, s: 0.95 * f, color: 0xffa858 };
    });
    const hot = 0.5 + g.heat * 0.3 + g.flare * 0.6 + Math.sin(t * 7) * 0.05;
    look.lights.push({ x: MID, y: GRATE + 4, r: 170, s: hot, color: 0xff6c2c }, { x: MID, y: GRATE - 30, r: 90, s: g.flare * 0.9, color: 0xffb050 }, { x: 458, y: 62, r: 160, s: 0.5, color: 0xb8c8ff });
    this.bed.forEach((b, i) => b.setAlpha(Math.max(0, 1 - Math.abs(((t * 1.6) % 4) - i) * 0.9) + (i === 0 ? Math.max(0, (t * 1.6) % 4 - 3) : 0) + (i === 0 ? 0.3 : 0)));
    this.bedGlow.setDisplaySize(260, 56 + g.flare * 26).setAlpha(0.26 + g.heat * 0.14 + g.flare * 0.2);

    this.spots2.clear();
    this.food.forEach((img, i) => {
      const f = g.slots[i];
      img.setVisible(!!f);
      if (!f) return;
      const u = f.flip > 0 ? 1 - f.flip / FLIP_TIME : 1; // 0..1 through the flip
      const showing = u < 0.5 ? f.down : 1 - f.down; // before halfway you still see the old top
      const drop = Math.max(0, 1 - f.age * 5);
      img.setTexture(`fil-${f.kind}-${searStep(f.sear[showing])}`)
        .setPosition(SLOT_X[i], GRATE - 5 - Math.sin(u * Math.PI) * 34 * (u < 1 ? 1 : 0) - drop * 26)
        .setScale(1.25, 1.25 * (u < 1 ? Math.max(0.08, Math.abs(Math.cos(u * Math.PI))) : 1)).setRotation(u < 1 ? Math.sin(u * Math.PI) * 0.35 : 0);
      if (u >= 1) f.spice.forEach((sp) => {
        for (let k = 0; k < 13; k++) {
          const a = k * 2.4 + sp * 1.3, r = Math.sqrt((k + 1) / 14);
          this.spots2.fillStyle(SEASONINGS[sp].color).fillRect(Math.round(img.x + Math.cos(a) * r * 17), Math.round(img.y - 1 + Math.sin(a) * r * 6), 1, 1);
        }
      });
      if (u >= 1 && Math.random() < dt * (3 + 3 * Math.min(1, f.age))) this.smoke(img.x, f.sear[f.down] > 5.6 ? 0.5 : 0.26);
      if (u >= 1 && Math.random() < dt * 7) this.mote('px', img.x + (Math.random() - 0.5) * 36, GRATE + 2, { vx: (Math.random() - 0.5) * 34, vy: -26 - Math.random() * 30, g: 90, life: 0.4, size: 1, color: 0xffe6a0, add: true, depth: 14 });
    });
    if (g.flare > 0.3 && Math.random() < dt * 40) this.mote('flame', SLOT_X[g.last] + (Math.random() - 0.5) * 40, GRATE + 3, { vy: -24, life: 0.3, add: true, depth: 12, size: 0.8 + g.flare * 0.6 });
    if (Math.random() < dt * (5 + g.heat * 12)) this.mote('px', MID + (Math.random() - 0.5) * 200, GRATE, { vx: (Math.random() - 0.3) * 14, vy: -24 - Math.random() * 30, life: 2.6 + Math.random() * 2, size: 1 + Math.random() * 0.6, color: Math.random() < 0.6 ? 0xff8a30 : 0xffd27a, add: true, wob: 16, depth: 26 });

    if (this.shake) {
      const s = this.shake; s.t += dt;
      const x = SLOT_X[s.slot];
      this.jar.setVisible(true).setTexture(`jar-${s.spice}`).setPosition(x + Math.sin(s.t * 38) * 5, GRATE - 44 + Math.cos(s.t * 38) * 3).setRotation(Math.PI + Math.sin(s.t * 38) * 0.25);
      for (let i = 0; i < 2; i++) this.mote('px', this.jar.x + (Math.random() - 0.5) * 12, GRATE - 34, { vx: (Math.random() - 0.5) * 26, vy: 16, g: 150, life: 0.52, size: 1, color: SEASONINGS[s.spice].color, add: s.spice === 2, depth: 21 });
      if (s.t > 0.8) { this.shake = null; this.jar.setVisible(false); }
    }
    for (let i = this.plates.length - 1; i >= 0; i--) {
      const p = this.plates[i]; p.t += dt / 0.55;
      const u = Math.min(1, p.t);
      p.img.setPosition(p.x + (446 - p.x) * u, GRATE - 5 - Math.sin(u * Math.PI) * 50 - u * 26).setScale(1.25 - u * 0.5).setRotation(u * 0.6);
      if (u >= 1) { p.img.destroy(); this.plates.splice(i, 1); }
    }
  }
}
