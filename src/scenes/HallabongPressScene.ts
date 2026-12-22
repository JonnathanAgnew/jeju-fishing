// Hallabong Press (v0.6 Pass 2): fifteen seconds in a citrus-grove stall. Slice each Hallabong along
// its glowing line, then pump the lever press; the juice fills glasses of ade for tonight's Beach
// Grill. Mouse: drag to slice, click (or drag the lever down) to pump. Keyboard: Space does both, with
// a knife that swings across the line. Tuning: config/hallabongData.ts. Once-a-day and stock rules:
// systems/PierActivities.ts.
import Phaser from 'phaser';
import { CUT_ANGLES, PRESS, type CutGrade } from '../config/hallabongData';
import { RENDER_ZOOM } from '../config/gameConfig';
import { audio } from '../systems/AudioManager';
import { ADE_MAX_GLASSES, beginDaily, playedToday, stockAde } from '../systems/PierActivities';
import { HallabongOverlay } from '../ui/dom/hallabongOverlay';
import { FRUIT_R, FRUIT_TEX, domeTexture, fruitTexture, halfTextures } from '../ui/hallabong/fruitArt';
import { GLASS_W, glassTexture } from '../ui/hallabong/glassArt';
import { BOARD, addGrove, knifeTexture } from '../ui/hallabong/groveArt';
import { CUP_Y, GLASS_BASE, JX, Juicer, RAM_UP, SPOUT_Y } from '../ui/hallabong/juicerArt';
import { goTo, onKey, text } from '../ui/widgets';

const LINE = 56; // half length of the glowing cut line
const PUMPS = PRESS.pumpsPerHalf * 2;
const ROW = { x: 206, step: 34.5, y: 264 };
const DOME = { full: 22, flat: 8 }; // height of a half on the cone, fresh and squeezed out

const ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = Phaser.Math.Clamp;

type Phase = 'ready' | 'drop' | 'cut' | 'split' | 'press' | 'clear' | 'done';
interface Bit { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; c: number; s: number; }
interface Pt { x: number; y: number; }

export class HallabongPressScene extends Phaser.Scene {
  private ui!: HallabongOverlay;
  private juicer!: Juicer;
  private fruit!: Phaser.GameObjects.Image;
  private halves: Phaser.GameObjects.Image[] = [];
  private dome!: Phaser.GameObjects.Image;
  private knife!: Phaser.GameObjects.Image;
  private row: Phaser.GameObjects.Image[] = [];
  private active!: Phaser.GameObjects.Image; // the glass under the spout
  private lineG!: Phaser.GameObjects.Graphics;
  private streamG!: Phaser.GameObjects.Graphics;
  private fxG!: Phaser.GameObjects.Graphics;

  private phase: Phase = 'ready';
  private u = 0; // seconds in the current phase
  private t = 0;
  private left = PRESS.seconds;
  private begun = false;
  private stocked = false;
  private leaving = false;
  private still = false;
  private fruitNo = 0;
  private angle = 0;
  private grade: CutGrade = 'clean';
  private pumps = 0;
  private press = 0; // lever swing 0-1
  private pumpAt = -1; // scene time of the last pump
  private pressed = 0; // glasses' worth of juice squeezed so far
  private poured = 0; // how much of it has reached the glasses
  private shownFull = 0; // glasses already slid off to the row
  private swap = 1; // 0-1 while a glass slides in
  private keys = false; // playing by keyboard: the swinging knife shows
  private guideT = 0;
  private stroke: Pt[] = [];
  private trail: (Pt & { at: number })[] = [];
  private drag: { y: number; base: number } | null = null;
  private bits: Bit[] = [];

  constructor() { super('HallabongPress'); }

  create(): void {
    this.input.enabled = true;
    this.phase = 'ready'; this.u = this.t = 0; this.left = PRESS.seconds;
    this.begun = this.stocked = this.leaving = false;
    this.fruitNo = 0; this.pumps = 0; this.press = 0; this.pumpAt = -1;
    this.pressed = this.poured = this.shownFull = 0; this.swap = 1;
    this.keys = false; this.guideT = 0; this.stroke = []; this.trail = []; this.drag = null;
    this.bits = []; this.halves = []; this.row = [];
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (playedToday('hallabongDay')) { this.leaving = true; goTo(this, 'UpgradeShop', { pier: true }); return; }

    this.cameras.main.fadeIn(300, 236, 244, 214);
    audio.setAmbient('day');
    addGrove(this);
    this.fruit = this.add.image(BOARD.x, BOARD.y, fruitTexture(this)).setOrigin(0.5, 64 / FRUIT_TEX).setDepth(20);
    this.halves = [0, 1].map(() => this.add.image(0, 0, fruitTexture(this)).setOrigin(0.5, 64 / FRUIT_TEX).setDepth(20).setVisible(false));
    this.juicer = new Juicer(this);
    this.dome = this.add.image(JX, CUP_Y + 2, domeTexture(this)).setOrigin(0.5, 1).setDepth(12).setVisible(false);
    this.streamG = this.add.graphics().setDepth(15.5);
    this.active = this.add.image(JX, GLASS_BASE, glassTexture(this, 0)).setOrigin(13.5 / GLASS_W, 1).setDepth(16);
    for (let i = 0; i < ADE_MAX_GLASSES; i++) {
      this.row.push(this.add.image(this.rowX(i), ROW.y, glassTexture(this, 0)).setOrigin(13.5 / GLASS_W, 1).setDepth(24 + i * 0.01));
    }
    this.row[0].setVisible(false); // it is already under the spout
    this.lineG = this.add.graphics().setDepth(21);
    this.fxG = this.add.graphics().setDepth(30);
    this.knife = this.add.image(0, 0, knifeTexture(this)).setOrigin(4 / 48, 44 / 48).setDepth(31).setVisible(false);
    this.angle = CUT_ANGLES[0];
    halfTextures(this, this.angle);

    this.ui = new HallabongOverlay(this, { onLeave: () => this.stop(), onStart: () => this.start(), onDone: () => this.exit() });
    this.ui.showStart();
    this.bindInput();
  }

  private rowX(i: number): number { return Math.round(ROW.x + i * ROW.step); }

  private bindInput(): void {
    const lift = () => { this.stroke = []; this.drag = null; };
    const release = () => { this.endStroke(); lift(); };
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!p.leftButtonDown() && !p.wasTouch) return;
      this.keys = false;
      const at = { x: p.x / RENDER_ZOOM, y: p.y / RENDER_ZOOM };
      this.stroke = [at];
      if (this.phase === 'press') { this.pump(); this.drag = { y: at.y, base: at.y }; }
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      this.extend({ x: p.x / RENDER_ZOOM, y: p.y / RENDER_ZOOM });
    });
    window.addEventListener('pointerup', release);
    window.addEventListener('touchend', release);
    window.addEventListener('pointercancel', lift);
    window.addEventListener('blur', lift);
    document.addEventListener('visibilitychange', lift);
    const pageHide = (e: PageTransitionEvent) => { if (!e.persisted) this.settle(); };
    window.addEventListener('pagehide', pageHide);
    onKey(this, (e) => {
      if (e.code === 'Escape') { this.stop(); return; }
      if (e.code !== 'Space') return;
      if (this.phase === 'ready') { this.keys = true; this.start(); return; }
      if (this.phase === 'done') { if (this.u > 0.5) this.ui.pressFocused(); return; }
      if (this.phase === 'press') this.pump();
      else if (this.phase === 'cut') {
        if (!this.keys) { this.keys = true; this.guideT = 0; this.say(); return; } // first press just brings out the knife
        this.cut(Math.abs(this.guide));
      }
    });
    // The press was handled on key-down; don't let the browser also click a focused button.
    const keyUp = (e: KeyboardEvent) => { if (e.code === 'Space') e.preventDefault(); };
    window.addEventListener('keyup', keyUp);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      lift();
      window.removeEventListener('pointerup', release);
      window.removeEventListener('touchend', release);
      window.removeEventListener('pointercancel', lift);
      window.removeEventListener('blur', lift);
      document.removeEventListener('visibilitychange', lift);
      window.removeEventListener('pagehide', pageHide);
      window.removeEventListener('keyup', keyUp);
      audio.stopLoops();
      this.settle(); // whatever way we left, the glasses already filled are on ice
    });
  }

  // ------------------------------------------------------------------ stock and exits

  /** Glasses that count: every full one, plus the last if the juice already pressed nearly fills it. */
  private get glasses(): number { return Math.min(ADE_MAX_GLASSES, Math.floor(this.pressed + 1 - PRESS.lastGlassFrom + 1e-6)); }

  /** Put the glasses on ice, exactly once, however the scene ends. */
  private settle(): void {
    if (this.stocked || !this.begun) return;
    this.stocked = true;
    stockAde(this.glasses);
  }

  private start(): void {
    if (this.begun || this.leaving) return;
    this.begun = true;
    beginDaily('hallabongDay');
    audio.click();
    this.ui.started();
    this.setPhase('cut');
    this.guideT = 0;
    this.say();
  }

  /** Escape / the corner button: before the clock starts today's go is kept, after it we finish up. */
  private stop(): void {
    if (this.leaving) return;
    if (!this.begun || this.phase === 'done') { this.exit(); return; }
    this.finish();
  }

  private exit(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.settle();
    audio.click();
    audio.stopLoops();
    this.cameras.main.resetFX(); // a fade-out is ignored while the opening fade-in still runs
    goTo(this, 'UpgradeShop', { pier: true });
  }

  private finish(): void {
    if (this.phase === 'done') return;
    this.stroke = []; this.drag = null;
    // Whatever was in the air comes to rest on the board.
    if (this.phase === 'drop' || this.phase === 'cut') this.fruit.setPosition(BOARD.x, BOARD.y).setScale(1);
    if (this.phase === 'split') this.halves.forEach((h, i) => h.setDepth(20).setScale(1).setAngle(i ? 7 : -7).setPosition(BOARD.x - this.dir.y * (i ? 15 : -15), BOARD.y + this.dir.x * (i ? 15 : -15)));
    this.settle();
    const n = this.glasses;
    // A nearly full last glass is topped up; the rest of a short one is the cook's.
    this.pressed = Math.max(n, Math.min(this.pressed, ADE_MAX_GLASSES));
    this.setPhase('done');
    this.knife.setVisible(false);
    this.ui.message('');
    if (n >= ADE_MAX_GLASSES) audio.perfect(); else if (n) audio.chime(); else audio.click();
    this.time.delayedCall(n >= ADE_MAX_GLASSES ? 700 : 450, () => { if (!this.leaving) { this.u = 0; this.ui.showDone(n); } });
  }

  // ------------------------------------------------------------------ slicing

  private get dir(): Pt { const a = (this.angle * Math.PI) / 180; return { x: Math.sin(a), y: -Math.cos(a) }; }
  /** Where the keyboard knife is, in world px across the line. */
  private get guide(): number { return -Math.cos((this.guideT / PRESS.guidePeriod) * Math.PI * 2) * PRESS.guideReach; }

  private extend(at: Pt): void {
    const from = this.stroke[this.stroke.length - 1];
    if (this.phase === 'press') {
      // Dragging the lever: every good pull down is another pump; lifting it back re-arms.
      if (!this.drag) this.drag = { y: at.y, base: at.y };
      this.drag.y = at.y;
      if (at.y < this.drag.base) this.drag.base = at.y;
      else if (at.y - this.drag.base >= PRESS.dragPump && this.pump()) this.drag.base = at.y;
      return;
    }
    if (!from) { this.stroke = [at]; return; }
    this.stroke.push(at);
    if (this.stroke.length > 60) this.stroke.shift();
    this.trail.push({ ...at, at: this.t });
    if (this.phase !== 'cut' && this.phase !== 'ready') return;
    const c = this.chord();
    // Out the far side: that's the cut.
    if (c && Math.hypot(at.x - BOARD.x, at.y - BOARD.y) > FRUIT_R + 4) this.tryCut(c);
  }

  /** Letting go part-way through still cuts if the blade got most of the way. */
  private endStroke(): void {
    if (this.phase !== 'cut' && this.phase !== 'ready') return;
    const c = this.chord();
    if (c) this.tryCut(c);
  }

  /** The part of the current stroke inside the fruit: first and last points, on its rim where it crossed. */
  private chord(): [Pt, Pt] | null {
    let a: Pt | null = null, b: Pt | null = null;
    const r = FRUIT_R + 2;
    for (let i = 1; i < this.stroke.length; i++) {
      const p = this.stroke[i - 1], q = this.stroke[i];
      const dx = q.x - p.x, dy = q.y - p.y, fx = p.x - BOARD.x, fy = p.y - BOARD.y;
      const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - r * r, D = B * B - 4 * A * C;
      if (A < 1e-6 || D <= 0) continue;
      const t0 = Math.max(0, (-B - Math.sqrt(D)) / (2 * A)), t1 = Math.min(1, (-B + Math.sqrt(D)) / (2 * A));
      if (t0 >= t1) continue;
      a ??= { x: p.x + dx * t0, y: p.y + dy * t0 };
      b = { x: p.x + dx * t1, y: p.y + dy * t1 };
    }
    return a && b ? [a, b] : null;
  }

  private tryCut([a, b]: [Pt, Pt]): void {
    if (Math.hypot(b.x - a.x, b.y - a.y) < FRUIT_R * 2 * PRESS.minStroke) return;
    if (this.phase === 'ready') this.start(); // slicing the first fruit is as good as the button
    const d = this.dir;
    const off = (p: Pt) => Math.abs((p.x - BOARD.x) * -d.y + (p.y - BOARD.y) * d.x);
    this.cut((off(a) + off(b)) / 2);
  }

  /** `off` = how far the blade strayed from the line, in world px. */
  private cut(off: number): void {
    if (this.phase !== 'cut') return;
    this.grade = off <= PRESS.perfectWithin ? 'perfect' : off <= PRESS.cleanWithin ? 'clean' : 'rough';
    this.stroke = [];
    audio.slice();
    if (this.grade === 'perfect') audio.chime();
    const d = this.dir, n = { x: -d.y, y: d.x };
    const [ka, kb] = halfTextures(this, this.angle);
    this.fruit.setVisible(false);
    this.halves[0].setTexture(ka); this.halves[1].setTexture(kb);
    for (const h of this.halves) h.setVisible(true).setAlpha(1).setScale(1).setAngle(0).setPosition(BOARD.x, BOARD.y).setDepth(20);
    const count = this.grade === 'perfect' ? 34 : this.grade === 'clean' ? 22 : 12;
    for (let i = 0; i < count; i++) {
      const k = Math.random() * 2 - 1, side = Math.random() < 0.5 ? -1 : 1, v = 30 + Math.random() * 110;
      this.bit(BOARD.x + d.x * k * FRUIT_R, BOARD.y + d.y * k * FRUIT_R, n.x * side * v + d.x * k * 60, n.y * side * v + d.y * k * 60 - 50, 0.35 + Math.random() * 0.35);
    }
    const [label, color] = ({ perfect: ['Perfect cut!', 0xfff2a8], clean: ['Clean cut', 0xffffff], rough: ['Rough cut', 0xffcfae] } as const)[this.grade];
    this.pop(BOARD.x, BOARD.y - 62, label, color, this.grade === 'perfect');
    if (this.grade === 'perfect' && !this.still) this.cameras.main.shake(80, 0.0018);
    this.setPhase('split');
  }

  // ------------------------------------------------------------------ pressing

  private pump(): boolean {
    if (this.phase !== 'press' || this.t - this.pumpAt < PRESS.pumpCooldown) return false;
    this.pumpAt = this.t;
    this.pumps++;
    this.pressed = Math.min(ADE_MAX_GLASSES, this.pressed + PRESS.yield[this.grade] / PUMPS);
    const strength = this.grade === 'rough' ? 0.35 : this.grade === 'clean' ? 0.65 : 1;
    audio.squish(strength);
    // Juice bursts out all round the rim of the cup.
    for (let i = 0; i < 9 + strength * 9; i++) {
      const s = Math.random() < 0.5 ? -1 : 1;
      this.bit(JX + s * (14 + Math.random() * 14), CUP_Y - 2 - Math.random() * 6, s * (20 + Math.random() * 95), -30 - Math.random() * 95, 0.35 + Math.random() * 0.3);
    }
    return true;
  }

  private setPhase(p: Phase): void { this.phase = p; this.u = 0; if (p !== 'press') this.drag = null; }

  private say(): void {
    const first = this.fruitNo === 0;
    const m = this.phase === 'cut' ? (this.keys ? 'Space when the lines meet' : first ? 'Drag along the glowing line' : '')
      : this.phase === 'press' && this.fruitNo < 2 ? (this.keys ? 'Tap Space to pump the lever' : 'Click fast to pump the lever') : '';
    this.ui.message(m);
  }

  private nextFruit(): void {
    this.fruitNo++;
    this.angle = CUT_ANGLES[this.fruitNo % CUT_ANGLES.length];
    halfTextures(this, this.angle);
    this.fruit.setVisible(true).setScale(1).setPosition(BOARD.x, -40);
    this.setPhase('drop');
    this.ui.message('');
  }

  // ------------------------------------------------------------------ loop

  update(_t: number, dms: number): void {
    if (!this.ui || !this.fruit?.scene || this.leaving && !this.begun) return;
    const dt = Math.min(dms / 1000, 0.05);
    this.t += dt;
    this.u += dt;
    const playing = this.phase !== 'ready' && this.phase !== 'done';
    if (playing) {
      const was = Math.ceil(this.left);
      this.left = Math.max(0, this.left - dt);
      this.ui.time(this.left);
      if (Math.ceil(this.left) < was && this.left > 0 && this.left <= PRESS.warnSeconds) audio.click();
    }
    this.guideT += dt;
    this.runPhase(dt);
    this.pourJuice(dt);
    this.paintLever();
    this.paintLine();
    this.paintBits(dt);
    if (playing && (this.left <= 0 || this.poured >= ADE_MAX_GLASSES - 1e-6)) this.finish();
  }

  private runPhase(_dt: number): void {
    const u = this.u, f = this.fruit;
    if (this.phase === 'ready' || (this.phase === 'cut' && !this.keys)) {
      // The fruit breathes a little, asking to be cut.
      const s = this.still ? 0 : Math.sin(this.t * 5) * 0.012;
      f.setPosition(BOARD.x, BOARD.y).setScale(1 + s, 1 - s);
    } else if (this.phase === 'cut') f.setPosition(BOARD.x, BOARD.y).setScale(1);
    else if (this.phase === 'drop') {
      const k = u / PRESS.dropTime;
      if (k < 0.62) f.setPosition(BOARD.x, mix(-40, BOARD.y, (k / 0.62) ** 2)).setScale(0.94, 1.08);
      else { const b = Math.sin(((k - 0.62) / 0.38) * Math.PI); f.setPosition(BOARD.x, BOARD.y + b * 5).setScale(1 + b * 0.13, 1 - b * 0.15); }
      if (k >= 1) { this.setPhase('cut'); this.guideT = 0; this.say(); }
    } else if (this.phase === 'split') {
      const d = this.dir, n = { x: -d.y, y: d.x }, open = ease(u / 0.12);
      this.halves.forEach((h, i) => { const s = i ? 1 : -1; h.setPosition(BOARD.x + n.x * s * 15 * open, BOARD.y + n.y * s * 15 * open).setAngle(s * 7 * open); });
      if (u > 0.12) this.hop((u - 0.12) / (PRESS.splitTime - 0.12), 0);
      if (u >= PRESS.splitTime) { this.seat(0); this.pumps = 0; this.setPhase('press'); this.say(); }
    } else if (this.phase === 'press') {
      const second = this.pumps >= PRESS.pumpsPerHalf;
      if (second && this.halves[1].visible) { this.flick(); this.seat(1); }
      if (this.pumps >= PUMPS && this.t - this.pumpAt > 0.08) { this.setPhase('clear'); this.flick(); }
    } else if (this.phase === 'clear' && u >= PRESS.clearTime) this.nextFruit();
  }

  /** A half arcs from the board over to the cup. */
  private hop(k: number, i: number): void {
    const h = this.halves[i], t = clamp(k, 0, 1), x0 = BOARD.x - 14;
    h.setDepth(22).setPosition(mix(x0, JX, t), mix(BOARD.y, CUP_Y - 14, t) - Math.sin(t * Math.PI) * 58).setScale(mix(1, 0.62, t)).setAngle(mix(0, 200, t));
  }

  private seat(i: number): void {
    this.halves[i].setVisible(false);
    this.dome.setVisible(true);
    audio.squish(0.15);
  }

  /** The squeezed-out peel is flicked over the counter's edge. */
  private flick(): void {
    this.dome.setVisible(false);
    const peel = this.add.image(JX - 10, CUP_Y - 2, domeTexture(this)).setOrigin(0.5, 1).setDepth(23).setScale(1.05, 0.38).setTint(0xf0c890);
    this.tweens.add({ targets: peel, x: JX - 74, angle: -160, duration: 420 });
    this.tweens.add({ targets: peel, y: CUP_Y - 34, duration: 150, ease: 'Quad.easeOut', onComplete: () => this.tweens.add({ targets: peel, y: 300, duration: 300, ease: 'Quad.easeIn', onComplete: () => peel.destroy() }) });
  }

  private pourJuice(dt: number): void {
    const target = Math.min(this.pressed, ADE_MAX_GLASSES);
    if (this.swap < 1) this.swap = Math.min(1, this.swap + dt / PRESS.swapTime);
    const idx = this.shownFull; // the glass under the spout
    const inFlow = this.swap >= 1 && idx < ADE_MAX_GLASSES && target - this.poured > 1e-6;
    if (inFlow) {
      this.poured = Math.min(target, idx + 1, this.poured + PRESS.pourRate * dt);
      if (Math.random() < dt * 9) audio.pour(this.poured - idx);
    }
    const fill = clamp(this.poured - idx, 0, 1);
    this.active.setVisible(idx < ADE_MAX_GLASSES);
    if (idx < ADE_MAX_GLASSES) {
      const k = ease(this.swap);
      this.active.setTexture(glassTexture(this, fill)).setPosition(Math.round(mix(this.rowX(idx), JX, k)), Math.round(mix(ROW.y, GLASS_BASE, k) - Math.sin(k * Math.PI) * 14)).setDepth(k < 1 ? 26 : 16);
      if (this.swap >= 1) this.row[idx].setVisible(false);
    }
    const s = this.streamG.clear();
    if (inFlow || (this.swap >= 1 && this.t - this.pumpAt < 0.18 && this.phase !== 'done')) {
      const top = SPOUT_Y + 1, bot = Math.round(GLASS_BASE - 4 - fill * 28), w = inFlow ? 5 : 2;
      s.fillStyle(0xd9620e, 1).fillRect(JX - Math.ceil(w / 2), top, w + 1, bot - top);
      s.fillStyle(0xffa62c, 1).fillRect(JX - Math.floor(w / 2), top, w - 1, bot - top);
      if (inFlow) for (let y = top + (Math.floor(this.t * 90) % 7); y < bot; y += 7) s.fillStyle(0xffe08a, 1).fillRect(JX - 1, y, 1, 4);
      if (inFlow && Math.random() < dt * 30) this.bit(JX + (Math.random() - 0.5) * 8, bot, (Math.random() - 0.5) * 40, -30 - Math.random() * 30, 0.25);
    }
    if (fill >= 1 - 1e-6 && idx < ADE_MAX_GLASSES) this.glassDone(idx);
  }

  /** Full: a wheel of fruit, a straw, and off to its place in the row. */
  private glassDone(i: number): void {
    this.shownFull++;
    this.swap = 0;
    if (this.shownFull < ADE_MAX_GLASSES) this.row[this.shownFull].setVisible(false);
    const g = this.row[i].setVisible(true).setTexture(glassTexture(this, 1, true)).setPosition(JX, GLASS_BASE).setDepth(25 + i * 0.01);
    this.tweens.add({ targets: g, x: this.rowX(i), duration: 210, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: g, y: ROW.y - 12, duration: 100, ease: 'Quad.easeOut', onComplete: () => this.tweens.add({ targets: g, y: ROW.y, duration: 130, ease: 'Bounce.easeOut', onComplete: () => g.setDepth(24 + i * 0.01) }) });
    this.tweens.add({ targets: g, scaleX: { from: 1.18, to: 1 }, scaleY: { from: 0.86, to: 1 }, duration: 380, delay: 140, ease: 'Elastic.easeOut' });
    audio.clink();
    this.ui.glasses(this.shownFull);
    for (let k = 0; k < 8; k++) this.bits.push({ x: this.rowX(i) + (Math.random() - 0.5) * 20, y: ROW.y - 30, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40, g: 90, life: 0.5, max: 0.5, c: 0xfff6c0, s: 1 });
  }

  // ------------------------------------------------------------------ drawing

  private paintLever(): void {
    // Down fast with the pump, back up on the spring; a held drag keeps it down.
    const since = this.t - this.pumpAt;
    const swing = this.pumpAt < 0 ? 0 : since < 0.06 ? since / 0.06 : Math.max(0, 1 - (since - 0.06) / 0.16);
    const pull = this.drag && this.phase === 'press' ? clamp((this.drag.y - this.drag.base) / PRESS.dragPump, 0, 1) * 0.8 : 0;
    this.press = Math.max(swing, pull);
    const inHalf = this.phase === 'press' || this.phase === 'clear' ? this.pumps - (this.pumps > PRESS.pumpsPerHalf ? PRESS.pumpsPerHalf : 0) : 0;
    const done = clamp((inHalf - (1 - Math.min(1, since / 0.06))) / PRESS.pumpsPerHalf, 0, 1);
    const height = mix(DOME.full, DOME.flat, this.pumps ? done : 0);
    this.juicer.pose(this.press, mix(RAM_UP, CUP_Y + 1 - height, this.press));
    if (this.dome.visible) {
      const sq = 1 - height / DOME.full, squeeze = this.press * 0.12;
      this.dome.setScale(1 + sq * 0.12 + squeeze * 0.4, Math.max(0.3, height / DOME.full - squeeze));
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(0xffffff), Phaser.Display.Color.ValueToColor(0xecc694), 100, Math.round(sq * 100));
      this.dome.setTint(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
    }
  }

  private paintLine(): void {
    const g = this.lineG.clear(), kn = this.knife.setVisible(false);
    const cutting = this.phase === 'cut' || this.phase === 'ready';
    if (cutting) {
      const d = this.dir, glow = this.still ? 0.8 : 0.72 + Math.sin(this.t * 7) * 0.28;
      const march = this.still ? 0 : (this.t * 40) % 16;
      for (let k = -LINE; k <= LINE; k += 1) {
        const x = Math.round(BOARD.x + d.x * k), y = Math.round(BOARD.y + d.y * k);
        g.fillStyle(0x4fe9ff, 0.13 * glow).fillRect(x - 6, y - 3, 13, 7);
        g.fillStyle(0xaef8ff, 0.2 * glow).fillRect(x - 3, y - 2, 7, 5);
      }
      for (let k = -LINE; k <= LINE; k += 1) {
        const x = Math.round(BOARD.x + d.x * k), y = Math.round(BOARD.y + d.y * k), on = (((k - march) % 16) + 16) % 16 < 11;
        if (on) g.fillStyle(0x0b5a78, 0.8).fillRect(x - 2, y - 1, 4, 4);
      }
      for (let k = -LINE; k <= LINE; k += 1) if ((((k - march - 1) % 16) + 16) % 16 < 9) g.fillStyle(0xf4ffff, 1).fillRect(Math.round(BOARD.x + d.x * k) - 1, Math.round(BOARD.y + d.y * k), 2, 2);
      for (const s of [-1, 1]) { const x = Math.round(BOARD.x + d.x * LINE * s), y = Math.round(BOARD.y + d.y * LINE * s); g.fillStyle(0x0b5a78, 0.9).fillRect(x - 4, y - 4, 9, 9).fillStyle(0xf4ffff, 1).fillRect(x - 3, y - 3, 7, 7).fillStyle(0x4fe9ff, 1).fillRect(x - 1, y - 1, 3, 3); }

      if (this.keys && this.phase === 'cut') {
        // The keyboard knife swings across; its own line turns gold when it meets the glowing one.
        const o = this.guide, near = Math.abs(o) <= PRESS.cleanWithin, n = { x: -d.y, y: d.x };
        const cx = BOARD.x + n.x * o, cy = BOARD.y + n.y * o;
        for (let k = -LINE + 4; k <= LINE - 4; k += 1) { const x = Math.round(cx + d.x * k), y = Math.round(cy + d.y * k); g.fillStyle(0x3a1702, 0.8).fillRect(x - 1, y - 1, 3, 3); }
        for (let k = -LINE + 4; k <= LINE - 4; k += 1) g.fillStyle(near ? 0xffe23c : 0xffffff, 1).fillRect(Math.round(cx + d.x * k), Math.round(cy + d.y * k), 1, 1);
        kn.setVisible(true).setPosition(Math.round(cx + d.x * (LINE - 6)), Math.round(cy + d.y * (LINE - 6)));
      }
    }
    const p = this.input.activePointer;
    if (!this.keys && cutting && p.x / RENDER_ZOOM < 200 && p.y / RENDER_ZOOM > 96) kn.setVisible(true).setPosition(Math.round(p.x / RENDER_ZOOM), Math.round(p.y / RENDER_ZOOM));

    // The blade's trail.
    const f = this.fxG.clear();
    this.trail = this.trail.filter((q) => this.t - q.at < 0.16);
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i], w = Math.max(1, Math.round((1 - (this.t - b.at) / 0.16) * 4)), n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
      for (let k = 0; k < n; k++) f.fillStyle(0xffffff, 0.85).fillRect(Math.round(mix(a.x, b.x, k / n) - w / 2), Math.round(mix(a.y, b.y, k / n) - w / 2), w, w);
    }
  }

  private bit(x: number, y: number, vx: number, vy: number, life: number): void {
    const c = [0xffa62c, 0xffc04a, 0xf0780f, 0xffe08a][Math.floor(Math.random() * 4)];
    this.bits.push({ x, y, vx, vy, g: 320, life, max: life, c, s: Math.random() < 0.3 ? 3 : 2 });
  }

  private paintBits(dt: number): void {
    const g = this.fxG;
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bits) {
      b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      const s = b.life < b.max * 0.35 ? Math.max(1, b.s - 1) : b.s;
      g.fillStyle(b.c, 1).fillRect(Math.round(b.x), Math.round(b.y), s, s);
      if (b.s > 1 && Math.hypot(b.vx, b.vy) > 90) g.fillStyle(b.c, 0.55).fillRect(Math.round(b.x - b.vx * 0.018), Math.round(b.y - b.vy * 0.018), 1, 1);
    }
  }

  private pop(x: number, y: number, msg: string, color: number, big: boolean): void {
    const t = text(this, x, y, msg, { origin: [0.5, 0.5], bold: true, color, shadow: false, scale: big ? 1.9 : 1.5, depth: 40 });
    t.setStroke('#5a2404', big ? 4 : 3);
    const s = t.scaleX;
    t.setScale(s * 0.5);
    this.tweens.add({ targets: t, scale: s, duration: 140, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 14, alpha: 0, duration: 380, delay: 420, onComplete: () => t.destroy() });
  }
}
