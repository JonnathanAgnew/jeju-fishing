// The Fruit Squeezing Stand up close (v0.8), opened from the Beach Grill: pick a fruit off the shelf, swipe
// across the seven on the board, then work the lever until the big jug is full. Nothing can fail and there is
// no clock; the scene holds the grill still while this is open and drives update().
//
// The stall is pixel art on its own 320x180 canvas (1 art px = 3 px of the 960 px game), so it plays the same
// size at every UI Scale and in both graphics modes. Fruit buttons, the hint and the exit are HTML on top.
import Phaser from 'phaser';
import { JUICE_TIP } from '../../config/cookingData';
import { FRUITS, fruitById, SQUEEZE, type FruitId } from '../../config/fruitStandData';
import { audio } from '../../systems/AudioManager';
import { css, lerpRGB, rgb } from '../art';
import { jugFull, type Jug } from '../cooking/juicerStand';
import { FRUIT_PX, fruitHalf, fruitIcon } from '../fruit/fruitArt';
import { paintJug } from '../fruit/standArt';
import { Px, hash } from '../hallabong/px';
import { device, padStick, type ActionEvent } from '../actions';
import { prompt, swap } from './prompts';
import { sheetFoot } from './sheetFoot';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './juicerOverlay.css';

export interface JuicerHooks {
  /** A new fruit was picked (before the first cut). */
  picked(id: FruitId): void;
  /** One more fruit is in the jug. */
  squeezed(): void;
  closed(): void;
}

const W = 320, H = 180, R = FRUIT_PX / 2;
const N = SQUEEZE.fruits;
const BOARD = { x: 8, y: 76, w: 138, h: 86 };
/** Fruit centres: the first row of the board holds one more than the second. */
const SPOTS = Array.from({ length: N }, (_, i) => {
  const top = Math.ceil(N / 2), row = i < top ? 0 : 1, k = row ? i - top : i, n = row ? N - top : top;
  return { x: Math.round(BOARD.x + BOARD.w / 2 + (k - (n - 1) / 2) * 32), y: BOARD.y + 23 + row * 39 };
});
/** Where the knife waits: left of the first row, so one push to the right cuts it. */
const KNIFE_REST = { x: BOARD.x + 4, y: SPOTS[0].y };
const CUP = { x: 187, y: 68 }; // where a cut fruit sits in the press
const PIVOT = { x: 207, y: 57 }, ARM = 46;
const SPOUT = { x: 252, y: 91 };
const JUG = { x: 238, y: 98, w: 58, h: 70 };
const JUG_FLOOR = JUG.y + JUG.h - 2, JUG_DEPTH = JUG.h - 6; // paintJug's juice range
const BIN = { x: 187, y: 146 };
/** Seconds: a fruit hops into the press, the lever goes down, rests, comes up, and how long juice runs. */
const LOAD = 0.2, DOWN = 0.15, REST = 0.09, UP = 0.17, POUR = 0.42, FULL_BEAT = 1.5;

type Ctx = CanvasRenderingContext2D;
interface Drop { x: number; y: number; vx: number; vy: number; life: number; c: string; s: number; }

const box = (c: Ctx, x: number, y: number, w: number, hh: number, col: number, a = 1) => { c.fillStyle = css(rgb(col), a); c.fillRect(x, y, w, hh); };
const shade = (col: number, t: number) => css(lerpRGB(rgb(col), t > 0 ? [255, 255, 255] : [40, 14, 30], Math.abs(t)));

/** Lamp-lit bench, fruit shelf, cutting board and the still parts of the press. */
function paintStall(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  // Bench planks, warm in the lamplight and darker toward the corners.
  for (let y = 48; y < H; y++) for (let x = 0; x < W; x++) {
    const row = Math.floor((y - 48) / 17), grain = hash(Math.floor((x + row * 61) / 23), y) * 0.1 + hash(Math.floor((x + row * 37) / 90), row) * 0.14;
    const far = Math.min(1, Math.hypot((x - 165) / 215, (y - 112) / 120));
    c.fillStyle = css(lerpRGB(rgb((y - 48) % 17 === 16 ? 0x4a2a20 : 0x9c6640), [36, 18, 28], Math.min(0.8, far * far * 0.6 + grain)));
    c.fillRect(x, y, 1, 1);
  }
  // Header beam, then the back wall behind the shelf.
  box(c, 0, 0, W, 14, 0x3a2220); box(c, 0, 0, W, 1, 0x7a4c34); box(c, 0, 13, W, 1, 0x1c1016);
  box(c, 0, 14, W, 26, 0x241a2c);
  for (let x = 0; x < W; x += 16) box(c, x, 14, 1, 26, 0x18111f);
  box(c, 0, 14, W, 2, 0x120c18);
  // Fruit shelf, with a price-tag strip along its front.
  box(c, 0, 38, W, 2, 0xd9a066); box(c, 0, 40, W, 8, 0x8a5a38); box(c, 0, 47, W, 1, 0x3a2220); box(c, 0, 48, W, 3, 0x140c14, 0.45);
  // Cutting board.
  const b = BOARD;
  box(c, b.x + 2, b.y + 4, b.w, b.h, 0x140c14, 0.4);
  box(c, b.x, b.y + 1, b.w, b.h - 2, 0x5a3422); box(c, b.x + 1, b.y, b.w - 2, b.h, 0x5a3422);
  box(c, b.x + 1, b.y + 1, b.w - 2, b.h - 5, 0xe0b57c); box(c, b.x + 1, b.y + 1, b.w - 2, 1, 0xf8dcae); box(c, b.x + 1, b.y + b.h - 4, b.w - 2, 3, 0xb5804e);
  for (let y = b.y + 7; y < b.y + b.h - 8; y += 6) for (let x = b.x + 4; x < b.x + b.w - 8; x += 9) if (hash(x, y) > 0.45) box(c, x, y, 5 + Math.floor(hash(y, x) * 9), 1, 0xc89a62, 0.6);
  box(c, b.x + b.w - 14, b.y + b.h - 11, 8, 3, 0x8a5a38);
  // Press: base, two posts and a crossbar. The ram, cup front and lever move or sit in front of the fruit.
  box(c, 158, 166, 62, 5, 0x140c14, 0.4);
  box(c, 160, 162, 58, 6, 0x4c5468); box(c, 160, 162, 58, 1, 0x9aa6bc); box(c, 160, 167, 58, 1, 0x20131c);
  for (const x of [165, 206]) { box(c, x - 1, 52, 6, 110, 0x20131c); box(c, x, 52, 4, 110, 0x7c889e); box(c, x, 52, 1, 110, 0xd4deec); }
  box(c, 162, 50, 50, 6, 0x20131c); box(c, 163, 51, 48, 4, 0x5c6880); box(c, 163, 51, 48, 1, 0xaab6c8);
  // Peel bin.
  box(c, BIN.x - 15, BIN.y - 4, 30, 20, 0x20131c); box(c, BIN.x - 14, BIN.y - 1, 28, 16, 0x3f8f8c); box(c, BIN.x - 14, BIN.y - 1, 28, 2, 0x7fd6cc); box(c, BIN.x + 8, BIN.y + 1, 6, 14, 0x2a6a70);
  box(c, BIN.x - 13, BIN.y - 3, 26, 2, 0x102a30);
  // Jug mat.
  c.fillStyle = css(rgb(0x140c14), 0.4); c.beginPath(); c.ellipse(JUG.x + JUG.w / 2 + 3, JUG.y + JUG.h, 38, 6, 0, 0, 7); c.fill();
  return cv;
}

export class JuicerOverlay {
  private layer: HTMLElement;
  private c: Ctx;
  private stall = paintStall();
  private shelf: HTMLElement;
  private tiles: HTMLButtonElement[] = [];
  private hint: HTMLElement;
  private banner: HTMLElement;
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private jug!: Jug;
  private shown = false;
  private t = 0;
  private drops: Drop[] = [];
  private trail: { x: number; y: number; t: number }[] = [];
  private swipe: { x: number; y: number } | null = null;
  private flash: number[] = Array(N).fill(0); // s left on each fruit's cut flash
  // Press
  private step: 'load' | 'ready' | 'down' | 'rest' | 'up' = 'load';
  private stepT = 0;
  private again = false; // a press asked for while the last one was still moving
  private pour = 0;
  private level = 0;
  private jugCv: { key: string; cv: HTMLCanvasElement } = { key: '', cv: document.createElement('canvas') };
  private peel: { t: number } | null = null;
  private peels = 0;
  private fullT = 0;

  /** The pad's knife, and whether its trigger is down. */
  private knife = { ...KNIFE_REST };
  private holding = false;

  constructor(private scene: Phaser.Scene, private hooks: JuicerHooks) {
    this.layer = mountSceneUi(scene, 'ember', 'juicer-ui');
    const cv = h('canvas', { class: 'jc-stage', width: String(W), height: String(H), 'aria-hidden': 'true' });
    this.c = cv.getContext('2d')!;
    this.c.imageSmoothingEnabled = false;
    this.shelf = h('div', { class: 'jc-shelf', role: 'group', 'aria-label': 'Fruit' });
    for (const f of FRUITS) {
      const b = h('button', { type: 'button', class: 'jc-fruit', 'aria-pressed': 'false' },
        h('img', { src: fruitIcon(f.id).toDataURL(), alt: '', draggable: 'false' }), h('span', {}, f.name));
      b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); this.pick(f.id); });
      this.tiles.push(b);
      this.shelf.append(b);
    }
    this.hint = h('p', { class: 'jc-hint', 'aria-live': 'polite' });
    this.banner = h('p', { class: 'jc-banner', role: 'status' });
    this.layer.append(h('div', { class: 'jc-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Fruit squeezing stand', tabindex: '-1' },
      cv, h('h2', { class: 'jc-title' }, 'Fruit squeezing stand'),
      this.shelf, this.hint,
      sheetFoot(glassButton(['Back to the grill', prompt('grill.juicer/back')], () => this.close(), { class: 'jc-close', ariaLabel: 'Back to the grill' })), this.banner));

    const at = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      if (jugFull(this.jug)) { if (this.fullT > 0.4) this.close(); return; }
      if (this.sliced()) { this.press(); return; }
      this.swipe = at(e);
      this.sweep(this.swipe, this.swipe, R + 1);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!this.swipe) return;
      const p = at(e);
      this.trail.push({ ...p, t: 0.16 });
      this.sweep(this.swipe, p, R - 3);
      this.swipe = p;
    });
    const up = () => { this.swipe = null; };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
  }

  get open(): boolean { return this.shown; }

  show(jug: Jug): void {
    this.jug = jug;
    this.shown = true;
    this.level = jug.pressed / N;
    this.peels = jug.pressed;
    this.step = 'load'; this.stepT = 0; this.again = false;
    this.pour = 0; this.fullT = 0; this.peel = null; this.swipe = null;
    this.knife = { ...KNIFE_REST }; this.holding = false;
    this.drops = []; this.trail = []; this.flash.fill(0);
    this.banner.classList.remove('is-on');
    this.banner.textContent = '';
    this.refresh();
    this.draw();
    this.layer.classList.add('is-open');
    this.layer.querySelector<HTMLElement>('.jc-sheet')!.focus({ preventScroll: true });
    audio.click();
  }

  close(): void {
    if (!this.shown) return;
    this.shown = false;
    this.layer.classList.remove('is-open');
    if (this.layer.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.hooks.closed();
  }

  /** The stand's controls while it is open. */
  act(e: ActionEvent): void {
    if (e.id === 'press') { if (e.device === 'pad') this.padPress(e.down); else if (e.down) this.spacePress(); return; }
    if (!e.down) return;
    if (e.id === 'back') this.close();
    else if (e.id === 'fruitPrev' || e.id === 'fruitNext') {
      const i = FRUITS.findIndex((f) => f.id === this.jug.fruit) + (e.id === 'fruitPrev' ? -1 : 1);
      this.pick(FRUITS[(i + FRUITS.length) % FRUITS.length].id);
    }
  }

  /** Space needs no aim: every press cuts the next fruit, then works the lever. */
  private spacePress(): void {
    if (jugFull(this.jug)) this.close();
    else if (this.sliced()) this.press();
    else {
      const i = this.jug.cut.indexOf(false), s = SPOTS[i];
      if (!this.still) for (let k = 0; k <= 6; k++) this.trail.push({ x: s.x - 16 + k * 5.3, y: s.y + 9 - k * 3, t: 0.1 + k * 0.012 });
      this.cutFruit(i);
    }
  }

  /** The trigger puts the knife down until it is let go. Once everything is cut, holding it keeps the lever going. */
  private padPress(down: boolean): void {
    if (down && jugFull(this.jug)) { if (this.fullT > 0.4) this.close(); return; }
    this.holding = down;
    if (!down || this.sliced()) return;
    this.trail.push({ ...this.knife, t: 0.16 });
    this.sweep(this.knife, this.knife, R + 1);
  }

  private moveKnife(dt: number): void {
    const s = padStick(this.scene, 'L');
    if (this.sliced() || (!s.x && !s.y)) return;
    const to = {
      x: Phaser.Math.Clamp(this.knife.x + s.x * SQUEEZE.knifeSpeed * dt, BOARD.x, BOARD.x + BOARD.w),
      y: Phaser.Math.Clamp(this.knife.y + s.y * SQUEEZE.knifeSpeed * dt, BOARD.y, BOARD.y + BOARD.h),
    };
    if (this.holding) { this.trail.push({ ...to, t: 0.16 }); this.sweep(this.knife, to, R - 3); }
    this.knife = to;
  }

  private started(): boolean { return this.jug.cut.some(Boolean); }
  private sliced(): boolean { return this.jug.cut.every(Boolean); }

  private pick(id: FruitId): void {
    if (this.started() || id === this.jug.fruit) return;
    this.jug.fruit = id;
    audio.click();
    this.hooks.picked(id);
    this.refresh();
  }

  /** Bring the shelf and the hint in line with the jug. */
  private refresh(): void {
    const locked = this.started();
    this.shelf.classList.toggle('is-locked', locked);
    this.tiles.forEach((b, i) => { b.setAttribute('aria-pressed', String(FRUITS[i].id === this.jug.fruit)); b.disabled = locked; });
    this.layer.dataset.phase = this.sliced() ? 'press' : 'cut';
    const cut = () => prompt('grill.juicer/press', { key: '', read: true }), arrows = [prompt('grill.juicer/fruitPrev', { key: '', read: true }), prompt('grill.juicer/fruitNext', { key: '', read: true })];
    this.hint.replaceChildren(...(jugFull(this.jug) ? [] : [this.sliced() ? swap(['Click or press Space to pull the lever'], ['Hold ', cut(), ' to work the lever'])
      : locked ? swap(['Cut the rest'], ['Hold ', cut(), ' and cut the rest'])
        : swap([`Pick a fruit, then swipe across all ${N}`], [...arrows, ` picks a fruit, `, cut(), ` cuts. Slice all ${N}`])]));
  }

  // ---------- cutting ----------
  /** Cut every fruit the blade passes on its way from a to b. */
  private sweep(a: { x: number; y: number }, b: { x: number; y: number }, reach: number): void {
    if (this.sliced()) return;
    const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
    SPOTS.forEach((s, i) => {
      const k = len ? Phaser.Math.Clamp(((s.x - a.x) * dx + (s.y - a.y) * dy) / len, 0, 1) : 0;
      if (!this.jug.cut[i] && Math.hypot(a.x + dx * k - s.x, a.y + dy * k - s.y) <= reach) this.cutFruit(i);
    });
  }

  private cutFruit(i: number): void {
    this.jug.cut[i] = true;
    this.flash[i] = 0.12;
    audio.slice();
    this.splash(SPOTS[i].x, SPOTS[i].y, 14, 70);
    if (this.sliced()) { this.swipe = null; this.stepT = -0.25; }
    this.refresh();
  }

  // ---------- pressing ----------
  private press(): void {
    if (this.step === 'ready') { this.step = 'down'; this.stepT = 0; } else if (this.step !== 'down') this.again = true;
  }

  private squeeze(): void {
    this.jug.pressed++;
    this.pour = POUR;
    audio.squish(1);
    audio.pour(this.jug.pressed / N);
    this.splash(CUP.x, CUP.y + 6, 16, 80);
    this.hooks.squeezed();
    if (jugFull(this.jug)) this.refresh();
  }

  private tickPress(dt: number): void {
    this.stepT += dt;
    if (this.step === 'load' && !jugFull(this.jug) && this.stepT >= LOAD) { this.step = 'ready'; this.stepT = 0; audio.squish(0.1); }
    if (this.step === 'ready' && this.again) { this.again = false; this.step = 'down'; this.stepT = 0; }
    else if (this.step === 'down' && this.stepT >= DOWN) { this.step = 'rest'; this.stepT = 0; this.squeeze(); }
    else if (this.step === 'rest' && this.stepT >= REST) { this.step = 'up'; this.stepT = 0; this.peel = { t: 0 }; }
    else if (this.step === 'up' && this.stepT >= UP) { this.step = 'load'; this.stepT = 0; }
  }

  /** 0 up, 1 all the way down. */
  private lever(): number {
    if (this.step === 'down') return Math.min(1, this.stepT / DOWN) ** 1.6;
    if (this.step === 'rest') return 1;
    return this.step === 'up' ? 1 - Phaser.Math.Easing.Sine.InOut(Math.min(1, this.stepT / UP)) : 0;
  }

  private splash(x: number, y: number, n: number, speed: number): void {
    if (this.still) return;
    const f = fruitById(this.jug.fruit);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.65);
      this.drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: 0.35 + Math.random() * 0.3, c: shade(k % 3 ? f.tint : f.flesh, k % 4 ? 0 : 0.4), s: k % 3 ? 1 : 2 });
    }
  }

  // ---------- frame ----------
  update(dt: number): void {
    if (!this.shown) return;
    this.t += dt;
    this.moveKnife(dt);
    if (this.holding && this.step === 'ready' && this.sliced()) this.press();
    if (this.sliced()) this.tickPress(dt);
    // Each press raises the jug by one seventh, while its juice runs.
    this.pour = Math.max(0, this.pour - dt);
    this.level = Math.min(this.jug.pressed / N, this.level + (dt / POUR / N) * 1.15);
    if (this.pour > 0 && !this.still && Math.random() < dt * 60) this.drops.push({ x: SPOUT.x + Math.random() * 3, y: this.surface(), vx: (Math.random() - 0.5) * 50, vy: -30 - Math.random() * 30, life: 0.25, c: shade(fruitById(this.jug.fruit).tint, 0.45), s: 1 });
    if (this.peel && (this.peel.t += dt / 0.3) >= 1) { this.peel = null; this.peels++; }
    this.flash = this.flash.map((v) => Math.max(0, v - dt));
    this.trail = this.trail.filter((p) => (p.t -= dt) > 0);
    this.drops = this.drops.filter((d) => { d.vy += 260 * dt; d.x += d.vx * dt; d.y += d.vy * dt; return (d.life -= dt) > 0; });
    if (jugFull(this.jug) && this.level >= 1) this.tickFull(dt);
    if (this.shown) this.draw();
  }

  private tickFull(dt: number): void {
    if (!this.fullT) {
      this.banner.textContent = '';
      this.banner.append(h('b', {}, 'Jug full'), h('span', {}, `Every guest you serve tips $${JUICE_TIP.min} to $${JUICE_TIP.max} more`));
      this.banner.classList.add('is-on');
      audio.perfect(); audio.clink();
      this.splash(JUG.x + JUG.w / 2, JUG.y + 4, 26, 95);
    }
    this.fullT += dt;
    if (this.fullT >= FULL_BEAT) this.close();
  }

  private surface(): number { return JUG_FLOOR - JUG_DEPTH * this.level; }

  private draw(): void {
    const c = this.c, j = this.jug, f = fruitById(j.fruit), lever = this.lever();
    c.drawImage(this.stall, 0, 0);
    // Warm light over the picked fruit on the shelf.
    const pick = FRUITS.indexOf(f) * (W / FRUITS.length);
    box(c, pick, 14, W / FRUITS.length, 24, 0xffb86a, 0.2); box(c, pick, 38, W / FRUITS.length, 2, 0xffe2b0);

    // Board: a dotted line shows where a swipe takes each row.
    if (!this.sliced()) for (const y of [SPOTS[0].y, SPOTS[N - 1].y]) {
      const row = SPOTS.map((s, i) => ({ s, i })).filter(({ s }) => s.y === y);
      if (!row.every(({ i }) => j.cut[i])) for (let x = row[0].s.x - 18; x < row[row.length - 1].s.x + 17; x += 5) box(c, Math.round(x), y, 3, 1, 0x7a4a2c, 0.75);
    }
    const loading = j.pressed, inPress = this.sliced() && !jugFull(j);
    SPOTS.forEach((s, i) => {
      if (i < loading || (i === loading && inPress && this.stepT >= 0 && this.step !== 'up' && this.step !== 'rest')) return;
      if (!j.cut[i]) {
        const hop = this.still ? 0 : Math.round(Math.max(0, Math.sin(this.t * 4 - i * 0.55)) * 1.4);
        box(c, s.x - 8, s.y + 9, 16, 3, 0x6a4028, 0.35);
        c.drawImage(fruitIcon(f.id), s.x - R, s.y - R - hop);
      } else {
        const out = 5 + Math.round(1 - this.flash[i] / 0.12);
        box(c, s.x - 13, s.y + 9, 27, 4, f.tint, 0.4);
        c.drawImage(fruitHalf(f.id), s.x - R - out, s.y - R - 2);
        c.drawImage(fruitHalf(f.id), s.x - R + out, s.y - R + 2);
      }
      if (this.flash[i] > 0) { c.globalAlpha = this.flash[i] / 0.12; box(c, s.x - 17, s.y - 1, 34, 2, 0xffffff); c.globalAlpha = 1; }
    });

    this.drawPress(c, lever, inPress);
    this.drawJug(c, f.tint);

    for (let k = 1; k < this.trail.length; k++) {
      const a = this.trail[k - 1], b = this.trail[k], w = Math.max(1, Math.round((b.t / 0.16) * 3)), n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
      if (n < 60) for (let q = 0; q <= n; q++) box(c, Math.round(a.x + ((b.x - a.x) * q) / n), Math.round(a.y + ((b.y - a.y) * q) / n) - (w >> 1), 1, w, 0xffffff, 0.9);
    }
    if (device.now === 'pad' && !this.sliced()) this.drawKnife(c);
    for (const d of this.drops) { c.fillStyle = d.c; c.fillRect(Math.round(d.x), Math.round(d.y), d.s, d.s); }
  }

  /** Point down on the board, handle toward the player. */
  private drawKnife(c: Ctx): void {
    const x = Math.round(this.knife.x), y = Math.round(this.knife.y) + (this.holding ? 1 : -2);
    for (let k = 0; k < 17; k++) { const w = Math.min(6, 1 + k); box(c, x - 1, y + k, w + 2, 1, 0x20131c); if (k) { box(c, x, y + k, w, 1, 0xb9c4d2); box(c, x, y + k, 1, 1, 0xffffff); } }
    box(c, x, y + 17, 6, 12, 0x20131c); box(c, x + 1, y + 17, 4, 11, 0x7a3b22); box(c, x + 1, y + 17, 1, 11, 0xa85a34);
  }

  private drawPress(c: Ctx, lever: number, inPress: boolean): void {
    const f = fruitById(this.jug.fruit), ram = 59 + Math.round(lever * 11);
    // The fruit on its way in, then flattening under the ram.
    const half = fruitHalf(f.id);
    if (inPress && (this.step === 'load' || this.step === 'ready' || this.step === 'down') && this.stepT >= 0) {
      const from = SPOTS[this.jug.pressed], k = this.step === 'load' ? Math.min(1, this.stepT / LOAD) : 1;
      const x = from.x + (CUP.x - from.x) * k, y = from.y + (CUP.y - from.y) * k - Math.sin(k * Math.PI) * 26, hh = Math.max(9, FRUIT_PX - Math.round(lever * 15));
      c.drawImage(half, Math.round(x - R), Math.round(y + R - hh), FRUIT_PX, hh);
    } else if (this.step === 'rest' || (this.step === 'up' && this.peel && this.peel.t < 0.1)) c.drawImage(half, CUP.x - R, CUP.y + R - 9, FRUIT_PX, 9);
    // Ram.
    box(c, 183, 55, 8, ram - 54, 0x20131c); box(c, 184, 55, 6, ram - 55, 0x8a96ac); box(c, 184, 55, 1, ram - 55, 0xe8f0f8);
    box(c, 174, ram - 1, 26, 6, 0x20131c); box(c, 175, ram, 24, 4, 0x5c6880); box(c, 175, ram, 24, 1, 0xaab6c8);
    // Strainer cup in front of the fruit, and the chute down to the jug.
    box(c, 171, 73, 32, 11, 0x20131c); box(c, 172, 74, 30, 9, 0xaab6c8); box(c, 172, 74, 30, 1, 0xf4f8fc); box(c, 197, 75, 5, 8, 0x7c889e);
    for (let x = 175; x < 196; x += 4) { box(c, x, 77, 2, 1, 0x5c6880); box(c, x + 2, 80, 2, 1, 0x5c6880); }
    const run = this.pour > 0;
    for (let x = 180; x <= SPOUT.x; x++) {
      const y = 85 + Math.round((x - 180) / 14);
      box(c, x, y - 1, 1, 6, 0x20131c); box(c, x, y, 1, 4, 0x7c889e); box(c, x, y, 1, 1, run ? f.tint : 0x4c5468); box(c, x, y + 3, 1, 1, 0xc4cede);
    }
    // A stream of juice down to whatever is in the jug.
    if (run) {
      const w = Math.min(4, 1 + Math.ceil((this.pour / POUR) * 4)), top = SPOUT.y - 1, end = Math.round(this.surface());
      box(c, SPOUT.x, top, w, end - top, f.tint); c.fillStyle = shade(f.tint, 0.5); c.fillRect(SPOUT.x, top, 1, end - top);
    }
    // Peels: one dropping, the rest in the bin.
    const bits = Math.min(6, this.peels);
    for (let k = 0; k < bits; k++) { box(c, BIN.x - 12 + k * 4, BIN.y - 5 - (k % 2), 5, 3, f.skin); box(c, BIN.x - 12 + k * 4, BIN.y - 5 - (k % 2), 4, 1, f.flesh); }
    if (this.peel) c.drawImage(half, CUP.x - R + 4, Math.round(CUP.y + 18 + this.peel.t * (BIN.y - CUP.y - 24)), 16, 6);
    // Lever, from its pivot on the crossbar out over the jug.
    const a = Phaser.Math.DegToRad(-7 + lever * 42), nudge = this.step === 'ready' && !this.still ? Math.sin(this.t * 7) * 0.03 : 0;
    const arm = (from: number, to: number, w: number, col: number, dy = 0) => { for (let r = from; r <= to; r += 0.5) box(c, Math.round(PIVOT.x + Math.cos(a + nudge) * r), Math.round(PIVOT.y + Math.sin(a + nudge) * r) + dy, 1, w, col); };
    arm(0, ARM + 1, 7, 0x20131c, -3); arm(0, ARM - 14, 5, 0x7c889e, -2); arm(0, ARM - 14, 1, 0xe8f0f8, -2);
    arm(ARM - 13, ARM, 5, 0xe0503c, -2); arm(ARM - 13, ARM, 1, 0xffa08a, -2); arm(ARM - 13, ARM, 1, 0x9a2a30, 2);
    box(c, PIVOT.x - 4, PIVOT.y - 4, 8, 8, 0x20131c); box(c, PIVOT.x - 3, PIVOT.y - 3, 6, 6, 0xaab6c8); box(c, PIVOT.x - 1, PIVOT.y - 1, 2, 2, 0x20131c);
  }

  /** The big jug, repainted only when its level or colour moves by a pixel. */
  private drawJug(c: Ctx, tint: number): void {
    const px = Math.round(this.level * JUG_DEPTH), key = `${tint}|${px}`;
    if (key !== this.jugCv.key) {
      const p = new Px(JUG.w + 24, JUG.h + 3);
      paintJug(p, 3, 2, JUG.w, JUG.h, { tint: px ? tint : null, fill: this.level });
      // One mark per fruit, so each press visibly reaches the next line.
      for (let k = 1; k < N; k++) p.rect(3 + JUG.w - 13, 2 + JUG.h - 2 - Math.round((JUG_DEPTH * k) / N), 8, 1, 0xffffff, 0.75);
      this.jugCv = { key, cv: p.canvas() };
    }
    c.drawImage(this.jugCv.cv, JUG.x - 3, JUG.y - 2);
  }
}
