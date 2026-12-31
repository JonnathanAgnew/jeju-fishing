// The Batch Bake as you play it: dough, pin, blade, brush, loaves and tray on the workbench, then the loaves colouring in
// the oven with the crust bar under them. It only draws what systems/BatchBake.ts says; the scene passes on each press.
// Everything here is a gameplay sprite, shared by 3D and 2D Lite; the bench and the oven behind it are scenery.
import Phaser from 'phaser';
import { GLASS } from '../../config/gameConfig';
import { BAKE, type BakeGrade } from '../../config/truckData';
import type { BakeStep, BatchBake } from '../../systems/BatchBake';
import { audio } from '../../systems/AudioManager';
import { asHud } from '../hud';
import { text, type UIText } from '../widgets';
import {
  BENCH_LOAF, DOUGH_STAGES, LoafSprite, OVEN_LOAF, Puffs, bladeTexture, brushTexture, crustTint, doughTexture, pinTexture, trayTexture, type BreadLook,
} from './bakeArt';
import { BREAD_RACK, DOUGH, LOAF_Y, OVEN_BAR, OVEN_MOUTH } from './layout';

const LEFT = DOUGH.x - DOUGH.span / 2;
const across = (u: number): number => LEFT + u * DOUGH.span;
/** Half the width of a grade's window around the mark, in px. */
const windowPx = (s: number): number => (s / BAKE.cross) * DOUGH.span;

const GRADE: Record<BakeGrade, { label: string; color: number }> = {
  perfect: { label: 'Perfect!', color: GLASS.amber }, good: { label: 'Good', color: GLASS.mint }, rough: { label: 'Rough', color: 0xffc4a8 },
};
/** The loaves in the oven, back to front. */
const OVEN_X = OVEN_MOUTH.x + OVEN_MOUTH.w / 2;
const OVEN_LOAF_Y = [OVEN_MOUTH.y + 11, OVEN_MOUTH.y + 20, OVEN_MOUTH.y + 29];
/** Seconds the tray takes between the bench and the oven. */
const SLIDE = 0.38;
/** The crust a Quick bake's loaves come out with. */
const QUICK_CRUST = 60;

export class BakeView {
  private bench: Phaser.GameObjects.Container;
  private dough: Phaser.GameObjects.Image;
  private guide: Phaser.GameObjects.Graphics;
  private loaves: LoafSprite[];
  private tray: Phaser.GameObjects.Image;
  private pin: Phaser.GameObjects.Image;
  private blade: Phaser.GameObjects.Image;
  private brush: Phaser.GameObjects.Image;
  private inOven: LoafSprite[];
  private bar: Phaser.GameObjects.Graphics;
  private barLabel: UIText;
  private t = 0;
  /** Where the tray is: 0 on the bench, 1 in the oven. */
  private slide = 0;
  private buttered = 0;
  private steamIn = 0;
  /** The crust when the tray came out, for tonight's rolls. */
  crust = 0;

  constructor(private scene: Phaser.Scene, private puffs: Puffs) {
    const add = scene.add;
    this.tray = add.image(0, 0, trayTexture(scene)).setVisible(false);
    this.dough = add.image(0, 0, doughTexture(scene, 0));
    this.loaves = LOAF_Y.map((y) => { const l = new LoafSprite(scene, 0, y - DOUGH.y, BENCH_LOAF); l.tint(crustTint(0)).root.setVisible(false); return l; });
    this.bench = add.container(DOUGH.x, DOUGH.y, [this.tray, this.dough, ...this.loaves.map((l) => l.root)]).setDepth(12);
    this.guide = asHud(add.graphics().setDepth(13));
    this.pin = add.image(LEFT, DOUGH.y, pinTexture(scene)).setDepth(14);
    this.blade = add.image(LEFT, DOUGH.y, bladeTexture(scene)).setOrigin(0.12, 0.88).setDepth(14).setVisible(false);
    this.brush = add.image(DOUGH.x, DOUGH.y, brushTexture(scene)).setOrigin(0.5, 0.9).setDepth(14).setVisible(false);
    this.inOven = OVEN_LOAF_Y.map((y) => { const l = new LoafSprite(scene, OVEN_X, y, OVEN_LOAF); l.root.setDepth(7).setVisible(false); return l; });
    this.bar = asHud(add.graphics().setDepth(8));
    this.barLabel = text(scene, OVEN_BAR.x + (OVEN_BAR.w * (BAKE.golden[0] + BAKE.golden[1])) / 200, OVEN_BAR.y + OVEN_BAR.h + 7.5, 'Golden brown', { origin: [0.5, 0.5], bold: true, scale: 0.75, color: GLASS.amber, depth: 8 }).setVisible(false);
  }

  // ---------- presses ----------
  /** A press landed on `step` with the marker at `at` and earned `grade`, or started the step when it earned none. */
  pressed(step: BakeStep, at: number, grade: BakeGrade | null, bake: BatchBake): void {
    if (!grade) {
      if (step === 'bake') audio.whoosh(0.3); else if (step !== 'butter') audio.click();
      return;
    }
    if (step === 'knead') this.fold(across(at), bake.folds.length);
    else if (step === 'score') this.slash(bake.cuts.length - 1, at);
    this.praise(grade, step === 'bake' ? OVEN_X : across(at), step === 'bake' ? OVEN_MOUTH.y : step === 'score' ? LOAF_Y[bake.cuts.length - 1] - 8 : DOUGH.y - 24);
  }

  private fold(x: number, folds: number): void {
    audio.squish(0.8);
    this.puffs.flour(x, DOUGH.y + 8, 14, 34, 15);
    this.scene.tweens.killTweensOf(this.dough);
    this.scene.tweens.add({ targets: this.pin, scaleY: { from: 0.86, to: 1 }, duration: 200, ease: 'Back.easeOut' });
    if (folds < BAKE.folds) {
      this.dough.setTexture(doughTexture(this.scene, Math.min(folds, DOUGH_STAGES - 1)));
      // Flat under the pin, then it springs back plumper than before.
      this.dough.setScale(1.1, 0.6);
      this.scene.tweens.add({ targets: this.dough, scaleX: 1, scaleY: 1, duration: 520, ease: 'Elastic.easeOut' });
      return;
    }
    // The last fold: the dough draws in and rolls out as three loaves.
    this.scene.tweens.add({ targets: this.dough, scaleX: 0.7, scaleY: 1.25, alpha: 0, duration: 180, ease: 'Quad.easeIn', onComplete: () => this.dough.setVisible(false) });
    this.loaves.forEach((l, i) => {
      l.root.setVisible(true).setScale(0.2, 0.7).setAlpha(0);
      this.scene.tweens.add({ targets: l.root, scaleX: 1, scaleY: 1, alpha: 1, duration: 380, delay: 120 + i * 80, ease: 'Back.easeOut' });
    });
  }

  private slash(i: number, at: number): void {
    audio.slice();
    const loaf = this.loaves[i], y = LOAF_Y[i];
    loaf.cut(at, 1);
    this.inOven[i].cut(at);
    this.scene.time.delayedCall(110, () => loaf.cut(at));
    this.scene.tweens.add({ targets: loaf.root, scaleY: { from: 0.8, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    this.puffs.flour(across(at), y, 6, 10, 15);
    const flick = this.scene.add.graphics().setDepth(16);
    flick.lineStyle(2, 0xffffff, 1).lineBetween(across(at) - 18, y + 8, across(at) + 18, y - 9);
    this.scene.tweens.add({ targets: flick, alpha: 0, duration: 200, onComplete: () => flick.destroy() });
  }

  private praise(grade: BakeGrade, x: number, y: number): void {
    const { label, color } = GRADE[grade];
    const t = text(this.scene, x, y, label, { origin: [0.5, 1], bold: true, scale: grade === 'perfect' ? 2 : 1.6, color, depth: 46 });
    t.setScale(0.4);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 180, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: t, y: y - 14, alpha: 0, duration: 420, delay: 480, ease: 'Sine.easeIn', onComplete: () => t.destroy() });
    if (grade === 'rough') return;
    if (grade === 'perfect') { audio.tugPop('perfect'); this.scene.cameras.main.shake(70, 0.002); } else audio.tugPop('good');
    for (let k = 0, n = grade === 'perfect' ? 10 : 5; k < n; k++) {
      const a = (k / n) * Math.PI * 2, s = this.scene.add.rectangle(x, y + 10, 2, 2, color).setDepth(45);
      this.scene.tweens.add({ targets: s, x: x + Math.cos(a) * 30, y: y + 10 + Math.sin(a) * 18, alpha: 0, duration: 420, ease: 'Quad.easeOut', onComplete: () => s.destroy() });
    }
  }

  /** Quick bake: the tray is simply there, plain and ready. */
  skipped(): void {
    this.crust = QUICK_CRUST;
    this.scene.tweens.killTweensOf([this.dough, ...this.loaves.map((l) => l.root)]);
    this.dough.setVisible(false);
    this.tray.setVisible(true).setAlpha(1);
    this.loaves.forEach((l) => l.cut(0.5).butter(0).root.setVisible(true).setScale(1).setAlpha(1));
    this.puffs.flour(DOUGH.x, DOUGH.y, 24, 90, 15);
  }

  // ---------- every frame ----------
  update(dt: number, bake: BatchBake): void {
    this.t += dt;
    const { step } = bake, x = across(bake.marker), rest = Math.round(Math.sin(this.t * 4) * 1.5);
    this.pin.setVisible(step === 'knead').setPosition(Math.round(x), DOUGH.y + (bake.running ? 0 : rest));
    const row = LOAF_Y[Math.min(bake.cuts.length, LOAF_Y.length - 1)];
    this.blade.setVisible(step === 'score').setPosition(Math.round(x), row - 1 + (bake.running ? 0 : rest));
    this.drawGuide(bake, row);
    this.brushOn(dt, bake, rest);
    this.moveTray(dt, bake);
    this.drawBar(bake);
  }

  /** The grade windows and the dotted line to press on. They stay out while a step waits for its first press. */
  private drawGuide(bake: BatchBake, row: number): void {
    const g = this.guide.clear(), { step } = bake;
    if (step !== 'knead' && step !== 'score') return;
    const x = across(bake.mark), [y, h] = step === 'knead' ? [DOUGH.y, 50] : [row, BENCH_LOAF.h];
    const good = windowPx(BAKE.good), perfect = windowPx(BAKE.perfect), top = y - h / 2;
    g.fillStyle(0x4ac08a, 0.2).fillRect(x - good, top, good * 2, h);
    g.fillStyle(0xffc830, 0.36).fillRect(x - perfect, top, perfect * 2, h);
    for (const side of [-1, 1]) g.fillStyle(0xc87a10, 0.75).fillRect(Math.round(x + side * perfect) - 0.5, top, 1, h);
    for (let k = 0; k < h; k += 4) g.fillStyle(0x5a2c10).fillRect(Math.round(x) - 0.5, top + k, 1, 2);
    if (step === 'knead') return;
    g.lineStyle(1, 0xffd84a, 0.9).strokeRoundedRect(LEFT - 3, row - BENCH_LOAF.h / 2 - 2, DOUGH.span + 6, BENCH_LOAF.h + 3, 7);
  }

  /** The brush works along each loaf in turn, and the shine follows it. */
  private brushOn(dt: number, bake: BatchBake, rest: number): void {
    const n = this.loaves.length, at = bake.butter * n, moving = bake.butter > this.buttered;
    if (moving) {
      audio.rub('brush', 0.7);
      this.loaves.forEach((l, i) => l.butter(at - i, i % 2 === 1));
      this.inOven.forEach((l) => l.butter(1));
      if (bake.butter >= 1) this.shine();
    }
    this.buttered = bake.butter;
    this.brush.setVisible(bake.step === 'butter');
    if (bake.step !== 'butter') return;
    if (!this.tray.visible) {
      this.tray.setVisible(true).setAlpha(0);
      this.scene.tweens.add({ targets: this.tray, alpha: 1, duration: 200, onStart: () => audio.clank() });
    }
    const i = Math.min(n - 1, Math.floor(at)), k = at - i, u = i % 2 ? 1 - k : k;
    const scrub = moving ? Math.sin(this.t * 26) * 3 : rest;
    this.brush.setPosition(Math.round(across(u)), LOAF_Y[i] + 3 + Math.round(scrub)).setAngle(moving ? Math.sin(this.t * 26) * 10 : 0);
    if (moving && Math.random() < dt * 14) this.puffs.steam(this.brush.x, this.brush.y - 4, 15);
  }

  /** Every top is buttered: a glint runs over them. */
  private shine(): void {
    audio.chime();
    this.loaves.forEach((l, i) => this.scene.tweens.add({ targets: l.root, scaleY: { from: 1.18, to: 1 }, duration: 260, delay: i * 60, ease: 'Back.easeOut' }));
    for (let k = 0; k < 9; k++) {
      const s = this.scene.add.star(across(0.1 + (k % 3) * 0.4) + k * 2, LOAF_Y[Math.floor(k / 3)] - 3, 4, 1, 4, 0xfffbe0).setDepth(15).setScale(0);
      this.scene.tweens.add({ targets: s, scale: 1, angle: 90, duration: 220, delay: k * 35, yoyo: true, onComplete: () => s.destroy() });
    }
  }

  /** The tray slides into the oven, where the loaves take over, and back out again. */
  private moveTray(dt: number, bake: BatchBake): void {
    const baking = bake.step === 'bake' && bake.running;
    if (baking) this.crust = bake.crust;
    this.slide = Phaser.Math.Clamp(this.slide + (baking ? dt : -dt) / SLIDE, 0, 1);
    const k = Phaser.Math.Easing.Sine.InOut(this.slide), inside = this.slide >= 1;
    const tint = crustTint(this.crust);
    for (const l of [...this.loaves, ...this.inOven]) l.tint(tint);
    this.inOven.forEach((l) => l.root.setVisible(inside));
    this.bench.setVisible(!inside).setScale(1 - 0.19 * k).setDepth(this.slide > 0 ? 17 : 12)
      .setPosition(Phaser.Math.Linear(DOUGH.x, OVEN_X, k), Phaser.Math.Linear(DOUGH.y, OVEN_LOAF_Y[1], k) + Math.sin(k * Math.PI) * 8);
    if (bake.step === 'bake' && !bake.running) this.bench.x += Math.round(Math.sin(this.t * 5) * 1.5);
    const steam = inside ? 3 + this.crust / 12 : bake.done && !bake.quick ? 12 : 0;
    this.steamIn -= dt * steam;
    if (this.steamIn > 0 || !steam) return;
    this.steamIn = 1;
    if (inside) this.puffs.steam(OVEN_MOUTH.x + Math.random() * OVEN_MOUTH.w, OVEN_MOUTH.y + 2, 8);
    else this.puffs.steam(this.bench.x + Phaser.Math.Between(-80, 80), this.bench.y + Phaser.Math.Between(-24, 14), 18);
  }

  /** How far the loaves have coloured, with the golden-brown band marked. */
  private drawBar(bake: BatchBake): void {
    const g = this.bar.clear(), on = bake.step === 'bake';
    this.barLabel.setVisible(on);
    if (!on) return;
    const { x, y, w, h } = OVEN_BAR, px = (c: number) => x + (c / 100) * w, [lo, hi] = BAKE.golden, [fineLo, fineHi] = BAKE.fine;
    g.fillStyle(0x10141a).fillRoundedRect(x - 2, y - 2, w + 4, h + 4, 3);
    for (let i = 0; i < w; i++) g.fillStyle(crustTint((i / w) * 100)).fillRect(x + i, y, 1, h);
    g.fillStyle(0xffffff, 0.3).fillRect(x, y, w, 1);
    g.lineStyle(1, 0x5ee8a6, 0.9).strokeRect(px(fineLo), y - 0.5, px(fineHi) - px(fineLo), h + 1);
    const ripe = bake.crust >= lo && bake.crust <= hi, pulse = ripe ? 0.5 + 0.5 * Math.sin(this.t * 18) : 0;
    g.lineStyle(1.5, ripe ? 0xffffff : 0xffd84a, 1).strokeRect(px(lo) - 0.5, y - 2, px(hi) - px(lo) + 1, h + 4);
    if (ripe) {
      g.lineStyle(1, 0xffd84a, 0.45 + 0.5 * pulse).strokeRect(px(lo) - 2, y - 3.5, px(hi) - px(lo) + 4, h + 7);
      g.lineStyle(1.5, 0xffe08a, 0.35 + 0.5 * pulse).strokeRoundedRect(OVEN_MOUTH.x - 1, OVEN_MOUTH.y - 1, OVEN_MOUTH.w + 2, OVEN_MOUTH.h + 2, 3);
    }
    const mx = px(bake.crust);
    g.fillStyle(0x10141a).fillRoundedRect(mx - 2.5, y - 4, 5, h + 8, 2);
    g.fillStyle(0xffffff).fillRoundedRect(mx - 1.5, y - 3, 3, h + 6, 1);
  }

  // ---------- into service ----------
  /** The bench is cleared: the loaves go to the cooling rack and the oven keeps the rest of the batch warm. */
  clear(bread: BreadLook, ms: number): void {
    for (const o of [this.pin, this.blade, this.brush, this.guide, this.bar, this.barLabel]) o.destroy();
    this.scene.tweens.killTweensOf(this.dough);
    this.dough.setVisible(false);
    this.scene.tweens.add({
      targets: this.bench, x: BREAD_RACK.x + BREAD_RACK.w / 2, y: BREAD_RACK.y + BREAD_RACK.h / 2, scale: 0.15, alpha: 0.4, duration: ms, ease: 'Sine.easeIn',
      onComplete: () => this.bench.destroy(),
    });
    this.inOven.forEach((l) => l.tint(bread.tint).cut(0.5).butter(bread.golden ? 1 : 0).root.setVisible(true).setAlpha(0));
    this.scene.tweens.add({ targets: this.inOven.map((l) => l.root), alpha: 1, duration: ms });
  }
}
