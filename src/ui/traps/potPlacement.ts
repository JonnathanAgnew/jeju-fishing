// The placement half of the crab pots: steer the skiff over the day's seafloor, read the signs of life
// and the sonar, and drop each pot where you like. Nothing is final until the closing card is
// confirmed, so leaving early drops nothing. Runs inside TrapHaulScene. Rules: systems/PotSpots.ts.
import Phaser from 'phaser';
import { CLOTH_COLORS, HAIR_COLORS, SKIN_TONES } from '../../config/avatarData';
import type { StepId } from '../../config/controlsData';
import { SPOT, type SpotGrade } from '../../config/trapData';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { FLOOR, TILT, gradeOf, makeSeafloor, tooClose, yieldAt, type Point, type Seafloor } from '../../systems/PotSpots';
import { PotSpotOverlay } from '../dom/potSpotOverlay';
import { asHud } from '../hud';
import { onAction, rumble } from '../actions';
import { padCap } from '../dom/pierPad';
import { Steering } from '../steering';
import { SKIFF_H, SKIFF_W, SeafloorView, ensureSpotSprites } from './seafloorArt';

const LIFT = 30; // the skiff floats this far up the screen from the ground beneath it
const TOSS = 0.16, SINK = 0.72; // seconds a pot spends in the air and in the water
const PING_REACH = 92;
const HINT = 'Look for kelp cracks, crab tracks, bubbles and shrimp. The more in one place, the better.';
const RANK: Record<SpotGrade, number> = { low: 0, good: 1, perfect: 2 };
const GLOW: Record<SpotGrade, number[]> = { low: [0xcfe0b2, 0x86bf9f], good: [0xeafcf6, 0x8df0c4], perfect: [0xffe9a0, 0xffc24a, 0xffffff] };

interface Dropped extends Point { grade: SpotGrade; age: number; landed: boolean; img: Phaser.GameObjects.Image; buoy: Phaser.GameObjects.Image; }
interface Bit { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; c: number; s: number; }
interface Ring { x: number; y: number; r: number; speed: number; max: number; c: number; flat: number; }

const clamp = Phaser.Math.Clamp;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface PlacementHooks { onPlaced(grades: SpotGrade[]): void; onLeave(): void; }

export class PotPlacement {
  private map: Seafloor;
  readonly view: SeafloorView;
  private ui: PotSpotOverlay;
  private skiff: Phaser.GameObjects.Image;
  private sonarG: Phaser.GameObjects.Graphics;
  private lineG: Phaser.GameObjects.Graphics;
  private topG: Phaser.GameObjects.Graphics;
  private pots: Dropped[] = [];
  private lifting: Dropped[] = [];
  private bits: Bit[] = [];
  private rings: Ring[] = [];
  private pos: Point; // the ground under the skiff
  private vel: Point = { x: 0, y: 0 };
  private mouse: Point | null = null;
  private steering: Steering;
  private pending: Point | null = null; // a click out of reach: sail there, then drop
  private reading: number = SPOT.sand;
  private hot = false;
  private ping = -1; // radius of the ping travelling out, or -1
  private pingIn = 0.7;
  private t = 0;
  private doneIn = -1;
  private hinted = false;
  private over = false;

  constructor(private scene: Phaser.Scene, private total: number, private hooks: PlacementHooks, private still: boolean) {
    const look = state.avatar;
    ensureSpotSprites(scene, { skin: (SKIN_TONES[look.skin] ?? SKIN_TONES[3]).color, hair: (HAIR_COLORS[look.hairColor] ?? HAIR_COLORS[0]).color, shirt: (CLOTH_COLORS[look.top] ?? CLOTH_COLORS[0]).color });
    this.steering = new Steering(scene);
    this.map = makeSeafloor(state.day);
    this.pos = { ...this.map.start };
    this.view = new SeafloorView(scene, this.map, still);
    this.sonarG = asHud(scene.add.graphics().setDepth(10));
    this.lineG = scene.add.graphics().setDepth(11);
    this.skiff = scene.add.image(0, 0, 'spot-skiff').setDepth(16);
    this.topG = scene.add.graphics().setDepth(18);
    this.ui = new PotSpotOverlay(scene, total, {
      onLeave: () => this.askLeave(), onLeaveSure: () => this.leave(), onStay: () => { audio.click(); this.ui.closeCard(); },
      onUndo: () => this.undo(), onConfirm: () => this.confirm(),
    });
    this.ui.message(HINT);
    this.bindInput();
  }

  private bindInput(): void {
    const { scene } = this;
    const clear = () => this.steering.clear();
    const at = (p: Phaser.Input.Pointer): Point => ({ x: clamp(p.worldX, FLOOR.x0, FLOOR.x1), y: clamp(p.worldY, FLOOR.y0, FLOOR.y1) });
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => { this.mouse = at(p); });
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!(p.leftButtonDown() || p.wasTouch) || !this.canDrop) return;
      this.mouse = at(p);
      this.pending = { ...this.mouse };
    });
    onAction(scene, (e) => {
      if (this.steering.hear(e)) { if (e.down) { e.prevent(); this.mouse = null; this.pending = null; } return; }
      if (!e.down) { if (e.id === 'dropPot') e.prevent(); return; } // the press was already handled; don't click a focused button too
      if (e.id === 'leave') this.askLeave();
      else if (e.id === 'main') this.ui.pressFocused();
      else if (e.id === 'dropPot') { this.pending = null; this.drop(); } else if (e.id === 'undo') this.undo();
    });
    window.addEventListener('blur', clear);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('blur', clear));
  }

  get step(): StepId | null { return this.over ? null : this.ui.cardOpen ? 'pier.card' : 'pots.place'; }

  // ---------------------------------------------------------------- choices

  private get canDrop(): boolean { return !this.over && !this.ui.cardOpen && this.pots.length < this.total && this.pots.every((p) => p.landed); }

  private drop(): void {
    if (!this.canDrop) return;
    const x = Math.round(this.pos.x), y = Math.round(this.pos.y);
    if (tooClose(x, y, this.pots)) { this.ui.message('Another pot is already working this spot. Try fresh ground.', 'warn'); audio.lid(false); return; }
    const { scene } = this;
    this.pots.push({
      x, y, grade: gradeOf(yieldAt(this.map, x, y, this.pots)), age: 0, landed: false,
      img: scene.add.image(x, y - LIFT, 'spot-pot').setDepth(17),
      buoy: scene.add.image(x, y - LIFT, 'spot-buoy').setDepth(14).setVisible(false),
    });
    audio.whoosh(0.2);
    this.ui.message('');
    this.refresh();
  }

  private land(p: Dropped): void {
    p.landed = true;
    p.img.setDepth(5);
    const big = p.grade === 'perfect';
    for (let i = 0; i < (big ? 34 : 16); i++) {
      const a = Math.random() * 6.28, v = 14 + Math.random() * (big ? 60 : 30);
      this.bits.push({ x: p.x + Math.cos(a) * 7, y: p.y + Math.sin(a) * 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v * TILT - (big ? 14 : 4), g: 0, life: 0.8, max: 0.8, c: GLOW[p.grade][i % GLOW[p.grade].length], s: i % 3 ? 1 : 2 });
    }
    if (p.grade === 'low') audio.dig();
    else {
      audio.tugPop(big ? 'perfect' : 'good');
      if (big) rumble('perfect');
      this.view.lure(p.x, p.y);
      for (let i = 0; i < (big ? 3 : 1); i++) this.rings.push({ x: p.x, y: p.y, r: 6 - i * 13, speed: big ? 95 : 70, max: big ? 62 : 38, c: GLOW[p.grade][1], flat: TILT });
      if (big && !this.still) this.scene.cameras.main.shake(140, 0.002);
    }
    this.ui.stamp(p.x, p.y, p.grade);
    this.refresh();
    if (this.pots.length === this.total) this.doneIn = 1.1;
    else this.ui.message(p.grade === 'low' ? 'Thin ground here. Look for more signs of life for the next one.' : 'This patch is taken now. Find the next one.', p.grade === 'low' ? 'hint' : 'good');
  }

  /** Haul the last pot back aboard. */
  private undo(): void {
    const p = this.pots[this.pots.length - 1];
    if (this.over || !p?.landed) return;
    this.pots.pop();
    this.doneIn = -1;
    p.age = 0;
    p.buoy.setVisible(false);
    this.lifting.push(p);
    this.ui.closeCard();
    this.ui.message('Pot back aboard.');
    audio.ratchet(1);
    audio.splash(0.2);
    this.refresh();
  }

  private confirm(): void {
    if (this.over || this.pots.length < this.total) return;
    this.over = true;
    audio.chime();
    // Hauled worst ground first, best last: no hidden order to learn, and the haul builds up.
    this.hooks.onPlaced(this.pots.map((p) => p.grade).sort((a, b) => RANK[a] - RANK[b]));
  }

  private askLeave(): void {
    if (this.over) return;
    if (this.ui.cardOpen === 'leave') { audio.click(); this.ui.closeCard(); return; }
    if (this.ui.cardOpen === 'done') { this.undo(); return; }
    if (this.pots.length === this.total && this.pots.every((p) => p.landed)) { this.doneIn = 0; return; } // the closing card has every choice
    audio.click();
    this.steering.clear();
    this.pending = null;
    this.ui.showLeave(this.pots.length);
  }

  private leave(): void {
    if (this.over) return;
    this.over = true;
    this.hooks.onLeave();
  }

  private refresh(): void { this.ui.pots(this.pots.filter((p) => p.landed).map((p) => p.grade), this.pots.length); }

  // ---------------------------------------------------------------- loop

  update(dt: number): void {
    this.t += dt;
    this.steer(dt);
    this.sonar(dt);
    if (this.doneIn >= 0 && !this.ui.cardOpen) { this.doneIn -= dt; if (this.doneIn < 0) this.ui.showDone(this.pots.map((p) => p.grade)); }
    this.view.update(dt, this.pos, this.ping);
    this.paintPots(dt);
    this.paintSkiff(dt);
    this.paintFx(dt);
  }

  private steer(dt: number): void {
    const { pos, vel } = this;
    let wx = 0, wy = 0;
    const free = !this.over && !this.ui.cardOpen;
    const push = this.steering.push;
    if (push.x || push.y) { this.mouse = this.pending = null; wx = push.x; wy = push.y; }
    const goal = this.pending ?? this.mouse;
    if (!free) wx = wy = 0;
    else if (wx || wy) { const n = Math.max(1, Math.hypot(wx, wy)); wx *= SPOT.speed / n; wy *= SPOT.speed / n; } else if (goal) {
      const dx = goal.x - pos.x, dy = goal.y - pos.y, d = Math.hypot(dx, dy);
      if (d > 1) { const v = Math.min(SPOT.speed * 1.25, d * 2.4) / d; wx = dx * v; wy = dy * v; }
      if (this.pending && d < 4) { this.pending = null; this.drop(); }
    }
    const k = 1 - Math.exp(-SPOT.glide * dt);
    vel.x += (wx - vel.x) * k; vel.y += (wy - vel.y) * k;
    pos.x = clamp(pos.x + vel.x * dt, FLOOR.x0, FLOOR.x1);
    pos.y = clamp(pos.y + vel.y * dt, FLOOR.y0, FLOOR.y1);
    if (!this.hinted && this.t > 7 && !this.pots.length) { this.hinted = true; this.ui.message('Watch the sonar. Click or press Space to drop a pot.', 'hint', ['Watch the sonar. Press', padCap('pots.place/dropPot'), 'to drop a pot.']); }
  }

  private sonar(dt: number): void {
    const now = yieldAt(this.map, this.pos.x, this.pos.y, this.pots);
    this.reading += (now - this.reading) * (1 - Math.exp(-9 * dt));
    this.ui.sonar(this.reading, gradeOf(this.reading));
    const listening = this.canDrop;
    const hot = listening && this.reading >= SPOT.perfect;
    if (hot && !this.hot) audio.rhythmCue(); // one soft note on finding a sweet spot
    this.hot = hot;
    if (this.ping >= 0) {
      this.view.startle(this.pos.x, this.pos.y, this.ping, dt);
      this.ping += 130 * dt;
      if (this.ping > PING_REACH) this.ping = -1;
    }
    this.pingIn -= dt;
    if (this.pingIn <= 0 && listening) {
      this.pingIn = mix(SPOT.ping[0], SPOT.ping[1], this.reading);
      this.ping = 8;
      audio.sonar(0.12 + 0.4 * this.reading);
    }
    this.paintReticle(listening);
  }

  // ---------------------------------------------------------------- drawing

  /** A dotted ellipse lying on the ground. */
  private ring(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, flat: number, c: number, a: number, gap = 1): void {
    const n = Math.max(12, Math.round(r * 5));
    g.fillStyle(c, a);
    for (let i = 0; i < n; i += gap) { const k = (i / n) * Math.PI * 2; g.fillRect(Math.round(x + Math.cos(k) * r), Math.round(y + Math.sin(k) * r * flat), 1, 1); }
  }

  /** The sonar's footprint. Its rim is the yield meter: more of it lights, and warmer, on richer ground. */
  private paintReticle(on: boolean): void {
    const g = this.sonarG.clear();
    const x = Math.round(this.pos.x), y = Math.round(this.pos.y), v = this.reading;
    if (this.ping >= 0) this.ring(g, x, y, this.ping, TILT, 0xd8fff2, 0.55 * (1 - this.ping / PING_REACH), 2);
    if (!on) return;
    const warm = v >= SPOT.perfect ? 0xffd45e : v >= SPOT.good ? 0xb6f29a : v > 0.2 ? 0x9fe8dc : 0x9cc8dc;
    // Lead line from the hull down to the ground.
    for (let k = 6; k < LIFT - 6; k += 3) g.fillStyle(0xf2fff8, 0.45).fillRect(x, y - LIFT + 10 + k * 0.72, 1, 1);
    const R = 17, N = 24, lit = Math.round(v * N), pulse = this.hot && !this.still ? Math.sin(this.t * 7) * 1.2 : 0;
    for (let i = 0; i < N; i++) {
      const a = Math.PI / 2 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI * 2) / N; // fills from the near edge round both sides
      const c = Math.cos(a), s = Math.sin(a) * TILT, isLit = i < lit;
      for (let r = R; r < R + (isLit ? 4 : 2); r++) {
        const px = Math.round(x + c * (r + pulse)), py = Math.round(y + s * (r + pulse));
        g.fillStyle(0x0c2f3e, 0.55).fillRect(px, py + 1, 2, 1);
        g.fillStyle(isLit ? warm : 0xe8fbf4, isLit ? 1 : 0.5).fillRect(px, py, isLit ? 2 : 1, 1);
      }
    }
    g.fillStyle(0x0c2f3e, 0.7).fillRect(x - 3, y + 1, 7, 1);
    g.fillStyle(warm, 1).fillRect(x - 3, y, 7, 1).fillRect(x, y - 2, 1, 5);
    if (this.hot) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const cx = x + sx * (25 + Math.round(pulse)), cy = y + sy * (18 + Math.round(pulse));
      g.fillStyle(0xffd45e, 1).fillRect(sx > 0 ? cx - 5 : cx, cy, 6, 2).fillRect(sx > 0 ? cx - 1 : cx, sy > 0 ? cy - 4 : cy, 2, 6);
    }
    if (this.pending) this.ring(g, this.pending.x, this.pending.y, 7, TILT, 0xfff2c4, 0.9, 3);
  }

  private paintPots(dt: number): void {
    const g = this.lineG.clear();
    const rope = (x: number, y0: number, y1: number, slack: number) => {
      for (let y = y0; y < y1; y += 1) {
        const f = (y - y0) / Math.max(1, y1 - y0);
        g.fillStyle(Math.floor(y) % 4 < 2 ? 0xf0d8a0 : 0x9c7a4c, 0.95).fillRect(Math.round(x + Math.sin(f * 5 + this.t * 1.6) * slack * Math.sin(f * Math.PI)), Math.round(y), 1, 1);
      }
    };
    for (const p of this.pots) {
      const was = p.age;
      p.age += dt;
      const top = p.y - LIFT + 4;
      if (p.age < TOSS) {
        const f = p.age / TOSS;
        p.img.setPosition(p.x, Math.round(top - 10 - Math.sin(f * Math.PI) * 9 + f * 8));
        continue;
      }
      if (was < TOSS) {
        p.img.setDepth(12);
        audio.splash(0.7);
        this.splash(p.x, top + 4);
        for (const r of [3, -7]) this.rings.push({ x: p.x, y: top + 6, r, speed: 34, max: 24, c: 0xf2fff8, flat: 0.42 });
      }
      const bob = Math.round(Math.sin(this.t * 2 + p.x) * 1.2);
      p.buoy.setVisible(p.age > TOSS + 0.12).setPosition(p.x, top + 1 + bob);
      const f = clamp((p.age - TOSS) / SINK, 0, 1);
      if (!p.landed) {
        const y = mix(top + 2, p.y - 5, f * f * 0.45 + f * 0.55);
        p.img.setPosition(Math.round(p.x + Math.sin(f * 11) * 3 * (1 - f)), Math.round(y)).setTint(mix(1, 0.8, f) > 0.9 ? 0xe4fff6 : 0xc8f0e6);
        if (Math.random() < dt * 40) this.bits.push({ x: p.x + (Math.random() - 0.5) * 12, y, vx: 0, vy: -24, g: 0, life: 0.7, max: 0.7, c: 0xeafcf6, s: 1 });
        rope(p.x, top + 6 + bob, y - 6, 3);
        if (f >= 1) this.land(p);
      } else {
        const squash = p.age - TOSS - SINK;
        p.img.setPosition(p.x, p.y - 5).setScale(1, squash < 0.09 ? 0.82 : 1);
        rope(p.x, top + 6 + bob, p.y - 11, 2.2);
      }
    }
    for (const p of this.lifting) {
      p.age += dt;
      const f = clamp(p.age / 0.4, 0, 1);
      p.img.setDepth(12).setPosition(p.x, Math.round(mix(p.y - 5, p.y - LIFT, f * f))).setAlpha(1 - Math.max(0, f - 0.7) / 0.3);
      if (f >= 1) { this.splash(p.x, p.y - LIFT); p.img.destroy(); p.buoy.destroy(); }
    }
    this.lifting = this.lifting.filter((p) => p.age < 0.4);
  }

  private paintSkiff(dt: number): void {
    const g = this.topG.clear();
    const { vel } = this;
    const x = Math.round(this.pos.x), y = Math.round(this.pos.y - LIFT + (this.still ? 0 : Math.sin(this.t * 2.1) * 1.1));
    if (Math.abs(vel.x) > 8) this.skiff.setFlipX(vel.x < 0);
    const dir = this.skiff.flipX ? -1 : 1;
    this.skiff.setPosition(x, y);
    // Pots still aboard ride on the foredeck.
    const deck = y - SKIFF_H / 2 + 13;
    const aboard = this.total - this.pots.length;
    for (let i = 0; i < aboard; i++) {
      const cx = x + dir * [2, 11, 6][i], w = 8, h = 6, px = cx - w / 2, py = deck - h - (i === 2 ? 6 : 0);
      g.fillStyle(0x141020, 1).fillRect(px - 1, py - 1, w + 2, h + 2);
      g.fillStyle(0xdfe8d8, 1).fillRect(px, py, w, h);
      g.fillStyle(0x3f5f66, 1).fillRect(px + 1, py + 1, 2, 2).fillRect(px + 5, py + 1, 2, 2).fillRect(px + 3, py + 3, 2, 2).fillRect(px + 1, py + 4, 1, 1).fillRect(px + 6, py + 4, 1, 1);
    }
    // Foam along the hull, and a wake that stretches with speed.
    const run = Math.hypot(vel.x, vel.y), foam = y + SKIFF_H / 2 - 1;
    for (let i = -14; i <= 13; i += 3) g.fillStyle(0xf2fff8, 0.8).fillRect(x + i + (Math.floor(this.t * 5 + i) % 2), foam, 2, 1);
    if (run > 24 && Math.random() < dt * run * 0.4) {
      const back = -dir * (SKIFF_W / 2 - 2);
      this.bits.push({ x: x + back, y: foam - 1 + (Math.random() - 0.5) * 4, vx: -vel.x * 0.12, vy: (Math.random() - 0.5) * 10, g: 0, life: 0.9, max: 0.9, c: 0xe6fbf2, s: Math.random() < 0.3 ? 2 : 1 });
    }
  }

  private splash(x: number, y: number): void {
    for (let i = 0; i < 18; i++) this.bits.push({ x: x + (Math.random() - 0.5) * 14, y, vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 60, g: 260, life: 0.5, max: 0.5, c: i % 3 ? 0xf2fff8 : 0xa8dcd0, s: i % 4 ? 1 : 2 });
  }

  private paintFx(dt: number): void {
    const g = this.topG;
    for (const r of this.rings) { r.r += r.speed * dt; if (r.r > 0) this.ring(g, r.x, r.y, r.r, r.flat, r.c, 0.9 * (1 - r.r / r.max)); }
    this.rings = this.rings.filter((r) => r.r < r.max);
    for (const b of this.bits) {
      b.life -= dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.life > 0) g.fillStyle(b.c, Math.min(1, (b.life / b.max) * 1.4)).fillRect(Math.round(b.x), Math.round(b.y), b.s, b.s);
    }
    this.bits = this.bits.filter((b) => b.life > 0);
  }
}
