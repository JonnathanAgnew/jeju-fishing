// Beach metal detector (v0.6, free roam since v0.8), once a day: wander a wide, busy beach, follow the
// beeps and the LEDs, dig where they peak, then cash in the finds. WASD, arrows, or a click (or held
// press) on the sand to walk; Space, the Dig button or a click on the coil to dig. Rules: systems/DetectorHunt.ts. Tuning and loot: config/detectorData.ts.
// Money and save rules: systems/PierActivities.ts.
import Phaser from 'phaser';
import { COPY } from '../config/copy';
import { PAD } from '../config/controlsData';
import { SKIN_TONES } from '../config/avatarData';
import { BEACH, HUNT } from '../config/detectorData';
import { attachBackdrop, backdropModule, showArt } from '../render3d/backdrop';
import type { BeachState } from '../render3d/MinigameBackdrops3D';
import { state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { DetectorHunt, type Target } from '../systems/DetectorHunt';
import { beginDaily, payDaily, playedToday } from '../systems/PierActivities';
import { Beach, inPool } from '../ui/detector/beachArt';
import { Crowd, LAYER } from '../ui/detector/crowd';
import { ensureLootSprites, findKey } from '../ui/detector/lootArt';
import { playerSheet, playMove } from '../ui/detector/people';
import { DetectorOverlay } from '../ui/dom/detectorOverlay';
import { onAction, setSteps } from '../ui/actions';
import { guardCard, LeaveCard, padCap } from '../ui/dom/pierPad';
import { Steering } from '../ui/steering';
import { goTo } from '../ui/widgets';

const BEACH_3D = backdropModule<BeachState>(() => import('../render3d/MinigameBackdrops3D').then((m) => m.BeachBackdrop3D));
const INK = 0x17151f;
const VIEW_W = 480, VIEW_H = 270;
const REPATH = 0.12; // seconds between looks at where a held press points
const SCOOP = 0.6; // seconds per dig
const LOOT_HOLD = 1.15, RELIC_HOLD = 3.1;
const SAND = [0xa3774a, 0xc09460, 0xb0844f, 0xfff6d8], WATER = [0xffffff, 0xb8f2e2, 0x7be0d8, 0xe4fbf4];

const ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Phase = 'sweep' | 'dig' | 'loot' | 'packing' | 'summary';
interface Bit { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; c: number; s: number; floor?: number; }

export class MetalDetectorScene extends Phaser.Scene {
  private ui!: DetectorOverlay;
  private beach!: Beach;
  private crowd!: Crowd;
  private hunt!: DetectorHunt;
  private me!: Phaser.GameObjects.Sprite;
  private look = '';
  private tool!: Phaser.GameObjects.Graphics;
  private glow!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private loot: Phaser.GameObjects.Image | null = null;
  private phase: Phase = 'sweep';
  private u = 0; // seconds in this phase
  private t = 0;
  private walked = 0; // seconds of actual sweeping
  private steering!: Steering;
  private leaveCard!: LeaveCard;
  private press: { x: number; y: number; since: number } | null = null; // a held press on the sand, in canvas fractions
  private repath = 0;
  private flag = { x: 0, y: 0, u: 9 }; // where the last click sent us
  private view = { x: 0, y: 0 }; // camera, before rounding
  private left = false; // drawn facing left
  private begun = false;
  private paid = false;
  private leaving = false;
  private digX = 0;
  private digY = 0;
  private scooped = false;
  private hit: Target | null = null;
  private tolds = new Set<string>();
  private bits: Bit[] = [];
  private lamp = 0; // LED on the detector's control box
  private shownSignal = 0;
  private count: { from: number; to: number; u: number; set: (n: number) => void } | null = null;
  private still = false;
  private why: 'all' | 'battery' | 'stopped' = 'stopped';

  constructor() { super('MetalDetector'); }

  create(): void {
    this.input.enabled = true;
    this.phase = 'sweep'; this.u = this.t = this.walked = this.lamp = this.shownSignal = 0;
    this.steering = new Steering(this); this.leaveCard = new LeaveCard(this); this.press = null; this.flag.u = 9; this.left = false;
    this.begun = this.paid = this.leaving = this.scooped = false;
    this.hit = null; this.loot = null; this.count = null; this.bits = []; this.tolds.clear(); this.why = 'stopped';
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setSteps(this, () => (this.leaving ? null : this.phase === 'summary' ? 'pier.card' : 'beach.sweep'));
    if (playedToday('metalDetectorDay')) { this.leaving = true; goTo(this, 'UpgradeShop', { pier: true }); return; }

    this.cameras.main.fadeIn(300, 236, 248, 246);
    audio.setAmbient('day');
    ensureLootSprites(this);
    this.hunt = new DetectorHunt();
    this.beach = new Beach(this);
    this.look = playerSheet(this);
    this.me = this.add.sprite(this.hunt.x, this.hunt.y, this.look, 0).setOrigin(0.5, 1);
    this.tool = this.add.graphics();
    this.glow = this.add.graphics().setDepth(3000);
    this.fx = this.add.graphics().setDepth(2000);
    this.view = this.camGoal();

    this.ui = new DetectorOverlay(this, this.hunt.targets.length, { onLeave: () => this.stop(), onDig: () => this.dig(), onMain: () => this.main() });
    this.crowd = new Crowd(this, () => this.ui.covered());
    this.ui.signal(0);
    this.ui.power(this.hunt.battery);
    this.ui.message(window.matchMedia('(pointer: coarse)').matches ? 'Tap the sand to walk there. Follow the beeps.' : 'Walk with WASD, or click the sand. Follow the beeps.', 'hint', ['Walk with', padCap('beach.sweep/stick'), 'and follow the beeps.']);
    this.bindInput();
    attachBackdrop<BeachState>(this, {
      module: BEACH_3D,
      state: () => ({ tide: () => this.beach.tide, walkers: (f) => { f(this.hunt.x, this.hunt.y); this.crowd.each(f); } }),
      on3d: (on) => { this.beach.in3d = on; showArt(this, this.beach.scenery, !on); },
    });
  }

  // ------------------------------------------------------------------ input

  private bindInput(): void {
    const release = () => { this.steering.clear(); this.press = null; };
    // Follow the press from the window, so it keeps leading while it passes over a DOM button.
    const aim = (e: PointerEvent) => { const r = this.game.canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
    const down = (e: PointerEvent) => {
      if (e.target !== this.game.canvas || e.button !== 0 || !this.sys.isActive()) return;
      this.press = { ...aim(e), since: this.t };
      const at = this.under(this.press), h = this.hunt;
      if (this.phase === 'sweep' && Math.hypot(at.x - h.coilX, at.y - h.coilY) < 11) { this.press = null; this.dig(); return; }
      this.repath = REPATH;
      this.flag = { ...at, u: 0 };
      if (this.phase === 'sweep') h.walkTo(at.x, at.y);
    };
    const move = (e: PointerEvent) => { if (this.press) Object.assign(this.press, aim(e)); };
    const up = () => { this.press = null; };
    const pageHide = (e: PageTransitionEvent) => { if (!e.persisted) this.settle(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    window.addEventListener('pagehide', pageHide);
    guardCard(this, () => this.phase === 'summary' && this.u <= PAD.cardGuardSec);
    onAction(this, (e) => {
      if (this.steering.hear(e)) { if (e.down) { e.prevent(); this.press = null; } return; }
      if (!e.down) { if (e.id === 'dig') e.prevent(); return; } // the press was already handled; don't also click a focused button
      if (e.id === 'dig') this.dig();
      else if (e.id === 'main') this.ui.pressMain();
      else if (e.id === 'leave') { if (e.device === 'pad' && this.phase !== 'summary') this.askLeave(); else this.stop(); }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
      window.removeEventListener('pagehide', pageHide);
      audio.stopLoops();
      this.settle(); // whatever way we left, the finds are paid for
    });
  }

  /** The spot on the beach under a point of the canvas. */
  private under(p: { x: number; y: number }): { x: number; y: number } { const c = this.cameras.main; return { x: c.scrollX + p.x * VIEW_W, y: c.scrollY + p.y * VIEW_H }; }

  // ------------------------------------------------------------------ money and exits

  private begin(): void {
    if (this.begun) return;
    this.begun = true;
    beginDaily('metalDetectorDay');
    this.ui.setStarted();
  }

  /** Pay for the finds, exactly once, however the scene ends. */
  private settle(): boolean {
    if (this.paid || !this.begun) return false;
    this.paid = true;
    if (this.hunt.total > 0) payDaily(this.hunt.total);
    return true;
  }

  /** The card's one button: cash in, then (by itself, or on a second press) back to the harbor. */
  private main(): void {
    if (this.leaving || this.phase !== 'summary') return;
    const from = state.money;
    if (this.hunt.total <= 0 || !this.settle()) { this.exit(); return; }
    audio.coin();
    const set = this.ui.paid(this.hunt.total);
    set(from);
    this.count = { from, to: state.money, u: 0, set };
  }

  /** Escape / the corner button: before the sweep counts, today's go is kept; after it, cash out. */
  private stop(): void {
    if (this.leaving) return;
    if (!this.begun || this.phase === 'summary') { this.exit(); return; }
    audio.click();
    this.showSummary();
  }

  private askLeave(): void {
    audio.click();
    this.leaveCard.ask(this.begun
      ? { title: 'Stop here?', text: 'You cash in what you found. The tide buries the rest until tomorrow.', stay: 'Keep sweeping', leave: 'Stop here' }
      : { title: 'Head back now?', text: 'You have not started yet, so you can still come back today.', stay: 'Stay here', leave: COPY.toHarbor }, () => this.stop());
  }

  private exit(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.settle();
    audio.click();
    this.cameras.main.resetFX(); // a fade-out is ignored while the opening fade-in still runs
    goTo(this, 'UpgradeShop', { pier: true });
  }

  private showSummary(): void {
    if (this.phase === 'summary') return;
    this.setPhase('summary');
    this.hunt.stop();
    this.loot?.destroy();
    this.loot = null;
    this.glow.clear();
    this.crowd.hush();
    this.ui.showSummary(this.hunt.finds, this.hunt.total, this.hunt.left, this.why);
    if (this.hunt.total > 0) audio.chime();
  }

  // ------------------------------------------------------------------ loop

  private setPhase(p: Phase): void { this.phase = p; this.u = 0; }
  private tell(id: string, text: string, tone: 'hint' | 'good' | 'warn' = 'hint'): void {
    if (this.tolds.has(id)) return;
    this.tolds.add(id);
    this.ui.message(text, tone);
  }

  update(_t: number, dms: number): void {
    if (!this.beach || !this.hunt || !this.ui || !this.me?.active || this.leaveCard.open) return;
    const dt = Math.min(dms / 1000, 0.05);
    this.t += dt;
    this.u += dt;
    this.flag.u += dt;
    if (this.phase === 'sweep') this.runSweep(dt);
    else if (this.phase === 'dig') this.runDig();
    else if (this.phase === 'loot') this.runLoot(dt);
    else if (this.phase === 'packing' && this.u > 0.9) this.showSummary();
    if (this.count) {
      const c = this.count;
      c.u += dt / 0.8;
      c.set(Math.round(mix(c.from, c.to, 1 - (1 - Math.min(1, c.u)) ** 3)));
      if (c.u > 2.1) { this.count = null; this.exit(); }
    }
    this.moveCamera(dt);
    this.beach.update(this.t, dt, this.hunt, this.hunt.targets, this.view, this.still);
    this.crowd.update(this.t, dt, this.hunt);
    this.paintWalker();
    this.paintTool();
    this.paintBits(dt);
    this.ui.digState(this.phase === 'sweep' && this.shownSignal >= 0.99, this.phase !== 'sweep');
  }

  private runSweep(dt: number): void {
    const h = this.hunt, { x: dx, y: dy } = this.steering.push;
    if (dx || dy) this.press = null;
    // A click walks there by itself; holding the press keeps leading the way.
    if (this.press && (this.repath -= dt) <= 0) {
      this.repath = REPATH;
      const at = this.under(this.press);
      if (!h.goal || Math.hypot(at.x - h.goal.x, at.y - h.goal.y) > 5) { h.walkTo(at.x, at.y); if (this.t - this.press.since > 0.3) this.flag.u = 9; }
    }
    if (h.goal && !dx && !dy) h.follow(dt); else h.walkKeys(dt, dx, dy);
    this.beach.step(h.x, h.y);
    if (h.speed > 4) {
      this.walked += dt;
      if (this.walked > HUNT.commitAfter) this.begin();
    }
    if (this.walked > 0 || this.begun) h.battery = Math.max(0, h.battery - dt);
    this.ui.power(h.battery);

    // The needle has a little weight, so racing past a spot makes it peak late.
    const s = h.signal();
    this.shownSignal += (s - this.shownSignal) * Math.min(1, dt * 16);
    if (Math.abs(s - this.shownSignal) < 0.006) this.shownSignal = s;
    this.ui.signal(this.shownSignal);
    audio.detectorBeep(this.shownSignal);
    this.lamp = this.shownSignal < 0.03 ? 0 : (this.lamp + dt * (1.4 + this.shownSignal * 11)) % 1;

    if (s > 0.12) this.tell('near', 'Something is down there. Keep going while the lights climb.');
    if (this.shownSignal > 0.98) this.tell('hot', 'All red. Dig right here!', 'good');
    if (h.battery <= HUNT.lowBattery) this.tell('low', 'The battery is nearly flat.', 'warn');
    if (h.battery <= 0) { this.why = 'battery'; this.ui.message('Battery flat. Time to head in.'); this.setPhase('packing'); h.stop(); }
  }

  private dig(): void {
    if (this.phase !== 'sweep' || this.leaving) return;
    this.begin();
    this.hunt.stop();
    this.digX = Math.round(this.hunt.coilX);
    this.digY = Math.round(this.hunt.coilY);
    this.scooped = false;
    this.setPhase('dig');
  }

  private runDig(): void {
    if (this.u > SCOOP * 0.42 && !this.scooped) {
      this.scooped = true;
      audio.dig();
      const f = this.side, wet = inPool(this.digX, this.digY);
      if (wet) audio.splash(0.4);
      for (let i = 0; i < 34; i++) this.bits.push({ x: this.digX + (Math.random() - 0.5) * 10, y: this.digY + 1, vx: -f * (10 + Math.random() * 60) + (Math.random() - 0.5) * 40, vy: -50 - Math.random() * 90, g: 330, life: 0.8, max: 0.8, c: (wet ? WATER : SAND)[i % 4], s: i % 3 ? 2 : 1, floor: this.digY + 2 + Math.random() * 8 });
      const r = this.hunt.dig();
      this.hit = r.result === 'hit' ? r.target : null;
      const at = this.beach.holes.find((o) => Math.hypot(o.x - this.digX, o.y - this.digY) < HUNT.near + 2 && o.kind === 'loose');
      const kind = r.result === 'hit' ? 'done' : r.result === 'near' ? 'loose' : 'empty';
      if (at) { at.kind = kind; at.x = Math.round((at.x + this.digX) / 2); at.y = Math.round((at.y + this.digY) / 2); } else this.beach.holes.push({ x: this.digX, y: this.digY, kind });
      if (r.result === 'near') { audio.clank(); this.ui.message('The scoop clinked on something. Dig once more.', 'good'); this.sparkle(this.digX, this.digY, 6); }
      if (r.result === 'empty') {
        this.ui.power(this.hunt.battery);
        this.ui.drain(HUNT.emptyDigCost);
        this.crowd.react('dud', this.hunt);
        this.ui.message(this.shownSignal > 0.03 ? 'Only sand here. Follow the lights until they turn red.' : 'Only sand here. Dig when you hear beeps.', 'warn');
      }
    }
    if (this.hit && this.u > SCOOP * 0.55) { this.popLoot(this.hit); return; }
    if (this.u > SCOOP) this.setPhase('sweep');
  }

  private popLoot(f: Target): void {
    this.hit = null;
    this.shownSignal = 0;
    this.ui.signal(0);
    this.ui.message('');
    this.loot = this.add.image(this.digX, this.digY, findKey(f)).setDepth(3100);
    this.loot.setData('find', f);
    this.setPhase('loot');
    if (f.kind === 'relic') { audio.perfect(); audio.chime(); if (!this.still) this.cameras.main.shake(160, 0.0016); } else if (f.kind === 'cap') audio.clank(); else audio.coin();
    if (f.kind !== 'cap') this.crowd.react('cheer', this.hunt);
    this.sparkle(this.digX, this.digY, f.kind === 'relic' ? 34 : f.kind === 'cap' ? 3 : 12);
    if (f.kind === 'relic') this.ui.found(f, 0, 48);
  }

  private runLoot(dt: number): void {
    const img = this.loot!, f = img.getData('find') as Target, relic = f.kind === 'relic';
    const hold = relic ? RELIC_HOLD : LOOT_HOLD, cam = this.view, rise = relic ? 0.7 : 0.42;
    // Finds hop up over the walker's head; a relic floats to the middle of the screen, under its name.
    const topY = relic ? cam.y + 145 : this.digY - 48, x1 = relic ? cam.x + VIEW_W / 2 : this.digX - this.side * 4;
    const k = Math.min(1, this.u / rise);
    let x = mix(this.digX, x1, k), y = mix(this.digY, topY, 1 - (1 - k) ** 2);
    if (k < 1) y -= Math.sin(k * Math.PI) * 14;
    if (k >= 1 && !relic && !this.tolds.has(`pop${f.x}`)) { this.tolds.add(`pop${f.x}`); this.ui.found(f, x1 - cam.x, topY - cam.y - 15); }
    if (relic && k >= 1) { y += Math.sin(this.t * 2.6) * 1.5; if (Math.random() < dt * 22) this.sparkle(x + (Math.random() - 0.5) * 34, y + (Math.random() - 0.5) * 34, 1); }
    const out = this.u - (hold - 0.32);
    if (out > 0) { // into the tray
      if (!this.tolds.has(`tray${f.x}`)) { this.tolds.add(`tray${f.x}`); this.ui.clearFound(); }
      const q = ease(out / 0.32), slot = this.ui.slotAt(this.hunt.finds.length - 1);
      x = mix(x, cam.x + slot.x, q); y = mix(y, cam.y + slot.y, q);
    }
    img.setPosition(Math.round(x), Math.round(y));
    this.paintGlow(relic ? Math.min(1, this.u / 0.6) * (out > 0 ? 1 - Math.min(1, out / 0.3) : 1) : 0, x, y);
    if (this.u < hold) return;
    this.glow.clear();
    img.destroy();
    this.loot = null;
    this.ui.tray(this.inOrder(), this.hunt.total);
    if (this.hunt.left) { this.setPhase('sweep'); this.tell('next', `${this.hunt.left} more out there. Keep sweeping.`); } else { this.why = 'all'; this.ui.message('That is everything. Nicely done!', 'good'); this.setPhase('packing'); }
  }

  /** Finds in the order they were dug up. */
  private order: Target[] = [];
  private inOrder(): Target[] {
    if (!this.hunt.finds.length) this.order = [];
    this.order = this.order.filter((t) => this.hunt.targets.includes(t));
    for (const t of this.hunt.finds) if (!this.order.includes(t)) this.order.push(t);
    return this.order;
  }

  /** Look a little ahead of the walker, and never past the ends of the beach. */
  private camGoal(): { x: number; y: number } {
    const h = this.hunt, ahead = Math.min(1, h.speed / HUNT.speed);
    return {
      x: Math.max(0, Math.min(BEACH.width - VIEW_W, h.x - VIEW_W / 2 + Math.cos(h.aim) * (18 + ahead * 26))),
      y: Math.max(0, Math.min(BEACH.height - VIEW_H, h.y - 150 + Math.sin(h.aim) * (8 + ahead * 16))),
    };
  }

  private moveCamera(dt: number): void {
    const cam = this.cameras.main, to = this.camGoal(), k = 1 - Math.exp(-dt * 4.5);
    this.view.x += (to.x - this.view.x) * k;
    this.view.y += (to.y - this.view.y) * k;
    // Round the walker's place on screen, not the camera's in the world, so the two never jitter apart.
    const snap = (at: number, view: number, max: number) => Math.max(0, Math.min(max, Math.round(at * 2) / 2 - Math.round((at - view) * 2) / 2));
    cam.scrollX = snap(this.hunt.x, this.view.x, BEACH.width - VIEW_W);
    cam.scrollY = snap(this.hunt.y, this.view.y, BEACH.height - VIEW_H);
  }

  // ------------------------------------------------------------------ drawing

  private get side(): 1 | -1 { return this.left ? -1 : 1; }

  private paintWalker(): void {
    const h = this.hunt, moving = this.phase === 'sweep' && h.speed > 6;
    if (Math.abs(Math.cos(h.face)) > 0.25) this.left = Math.cos(h.face) < 0;
    playMove(this.me, this.look, moving ? 'walk' : 'idle', Math.sin(h.face) < -0.5);
    this.me.anims.timeScale = moving ? 0.55 + (h.speed / HUNT.speed) * 0.75 : 1;
    const lean = this.phase === 'dig' ? Math.round(Math.sin(Math.min(1, this.u / SCOOP) * Math.PI) * 2) : 0;
    this.me.setFlipX(this.left).setPosition(Math.round(h.x * 2) / 2 + lean * this.side, Math.round(h.y * 2) / 2 + (lean ? 1 : 0)).setDepth(LAYER(h.y));
  }

  private paintTool(): void {
    const h = this.hunt, f = this.side, ax = Math.cos(h.aim), ay = Math.sin(h.aim);
    const g = this.tool.clear().setDepth(this.me.depth + (ay < -0.35 && this.phase !== 'dig' ? -0.1 : 0.1));
    const px = (x: number, y: number, w: number, hh: number, c: number, a = 1) => g.fillStyle(c, a).fillRect(Math.round(x), Math.round(y), w, hh);
    const line = (x0: number, y0: number, x1: number, y1: number, c: number, w = 1) => {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let i = 0; i <= n; i++) px(Math.round(mix(x0, x1, i / n)) - (w > 2 ? 1 : 0), Math.round(mix(y0, y1, i / n)) - (w > 2 ? 1 : 0), w, w, c);
    };
    const mx = this.me.x, my = this.me.y, skin = SKIN_TONES[state.avatar.skin]?.color ?? SKIN_TONES[3].color;
        // Detector: at the ready while sweeping, laid back over the shoulder while the scoop works.
    const digging = this.phase === 'dig';
    const hand = { x: mx + ax * 7 + (1 - Math.abs(ax)) * f * 5, y: my - 11 + ay * 2 };
    const sweep = this.phase === 'sweep' ? Math.sin(this.t * 4.2) : 0;
    const coil = digging ? { x: mx - f * 17, y: my - 3 } : { x: h.coilX + sweep * (3.2 + Math.abs(ay) * 2), y: h.coilY + sweep * ax * 1.4 };
    if (!digging) {
      const hot = this.phase === 'sweep' ? this.shownSignal : 0;
      if (hot > 0.5) { // rings running out over the sand
        const k = (this.t * (1 + hot * 1.6)) % 1, rx = 8 + k * 14;
        for (let a = 0; a < 40; a++) px(coil.x + Math.cos((a / 40) * Math.PI * 2) * rx, coil.y + 1 + Math.sin((a / 40) * Math.PI * 2) * rx * 0.34, 1, 1, hot > 0.98 ? 0xff5a3c : 0xffb52e, (1 - k) * 0.95);
      }
      px(coil.x - 8, coil.y + 3, 16, 1, 0x9a6c58, 0.45);
    }
    // Shaft, arm cup behind the elbow, control box with its lamp.
    const back = { x: hand.x - (coil.x - hand.x) * 0.3, y: hand.y - (coil.y - hand.y) * 0.3 };
    line(back.x, back.y, coil.x, coil.y - 1, INK, 3); line(back.x, back.y, coil.x, coil.y - 1, 0xdfe8ea); line(mix(back.x, coil.x, 0.6), mix(back.y, coil.y - 1, 0.6), coil.x, coil.y - 1, 0xf0b63c);
    px(back.x - 2, back.y - 1, 5, 4, INK); px(back.x - 1, back.y, 3, 2, 0x4c5a68);
    for (let y = -3; y <= 3; y++) for (let x = -8; x <= 8; x++) { // the coil: a flat ring seen at an angle
      const d = Math.hypot(x / 7.5, y / 2.6);
      if (d > 1.12) continue;
      px(coil.x + x, coil.y + y, 1, 1, d > 0.92 ? INK : d > 0.55 ? (y < 0 || x < -3 ? 0xffd66a : 0xe09a30) : 0x33404e);
    }
    const bx = mix(back.x, coil.x, 0.38), by = mix(back.y, coil.y, 0.38);
    px(bx - 3, by - 6, 7, 6, INK); px(bx - 2, by - 5, 5, 4, 0x2f6f86); px(bx - 2, by - 5, 5, 1, 0x8fd4dc);
    const on = this.phase === 'sweep' && this.shownSignal > 0.03 && this.lamp < 0.5;
    px(bx, by - 4, 2, 2, on ? (this.shownSignal > 0.78 ? 0xff5a3c : this.shownSignal > 0.52 ? 0xffc23e : 0x6ff0a8) : 0x123c44);
    // The arm that holds it.
    const sh = { x: mx + (Math.abs(ax) > 0.3 ? ax * 5 : f * 5), y: my - 16 };
    line(sh.x, sh.y, hand.x, hand.y, INK, 3); line(sh.x, sh.y, hand.x, hand.y, skin); px(hand.x - 1, hand.y - 1, 3, 3, INK); px(hand.x - 1, hand.y - 1, 2, 2, skin);
    if (this.flag.u < 0.45) { // a small mark where the click landed
      const k = this.flag.u / 0.45, r = 3 + k * 6;
      for (let a = 0; a < 20; a++) px(this.flag.x + Math.cos(a * 0.314) * r, this.flag.y + Math.sin(a * 0.314) * r * 0.5, 1, 1, 0xffffff, 1 - k);
    }
    if (digging) this.paintScoop(px, line, mx, my, skin);
  }

  /** The long-handled sand scoop: stab, lever back, fling. */
  private paintScoop(px: (x: number, y: number, w: number, h: number, c: number) => void, line: (x0: number, y0: number, x1: number, y1: number, c: number, w?: number) => void, mx: number, my: number, skin: number): void {
    const f = this.side, k = this.u / SCOOP;
    const stab = ease(k / 0.24), pull = ease((k - 0.38) / 0.3);
    const tip = { x: this.digX - f * pull * 5, y: this.digY - 5 - 14 * (1 - stab) + 6 * stab * (1 - pull) - pull * 13 };
    const grip = { x: mx + f * mix(9, 5, pull), y: my - 21 + stab * 5 + pull * 5 };
    line(grip.x, grip.y, tip.x, tip.y, INK, 3); line(grip.x, grip.y, tip.x, tip.y, 0xc98a4c);
    px(grip.x - 3, grip.y - 2, 7, 4, INK); px(grip.x - 2, grip.y - 1, 5, 2, 0xe4553e);
    const buried = stab > 0.9 && pull < 0.2;
    if (!buried) {
      const rows = ['kkkkkkkkk', 'khhhaaabk', 'kaokoakbk', '.kaaaabk.', '..kkkkk..'], c: Record<string, number> = { k: INK, h: 0xf0f6f4, a: 0xa8bac2, b: 0x6c808c, o: 0x4c5a68 };
      rows.forEach((r, y) => [...r].forEach((ch, x) => { if (c[ch] !== undefined) px(tip.x - 4 + x, tip.y - 1 + y, 1, 1, c[ch]); }));
      if (pull > 0.1) { px(tip.x - 3, tip.y - 3, 7, 2, 0xe2b870); px(tip.x - 2, tip.y - 4, 5, 1, 0xfdeebc); }
    }
    const hx = mix(grip.x, tip.x, 0.36), hy = mix(grip.y, tip.y, 0.36);
    line(mx + f * 4, my - 16, hx, hy, INK, 3); line(mx + f * 4, my - 16, hx, hy, skin); px(hx - 1, hy - 1, 3, 3, INK); px(hx - 1, hy - 1, 2, 2, skin);
  }

  /** A relic stops the world: the beach dims and slow gold rays turn behind it. */
  private paintGlow(k: number, x: number, y: number): void {
    const g = this.glow.clear();
    if (k <= 0) return;
    g.fillStyle(0x0c2244, 0.6 * k).fillRect(this.view.x - 4, this.view.y - 4, VIEW_W + 8, VIEW_H + 8);
    const spin = this.still ? 0 : this.t * 0.35;
    for (let i = 0; i < 10; i++) {
      const a = spin + (i * Math.PI) / 5, len = i % 2 ? 34 : 58;
      for (let r = 17; r < 17 + len * k; r += 0.6) {
        const f = (r - 17) / len, n = (1 - f) * (i % 2 ? 1.5 : 3);
        for (let j = -n; j <= n; j += 0.6) g.fillStyle(Math.abs(j) < n * 0.4 ? 0xfff6cc : 0xffcf62, k).fillRect(Math.round(x + Math.cos(a) * r - Math.sin(a) * j), Math.round(y + Math.sin(a) * r + Math.cos(a) * j), 1, 1);
      }
    }
  }

  private sparkle(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = n > 1 ? 24 + Math.random() * 70 : 4; this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (n > 1 ? 30 : 6), g: n > 1 ? 70 : 0, life: 0.8, max: 0.8, c: i % 3 ? 0xffe28a : 0xffffff, s: i % 4 ? 1 : 2 }); }
  }

  private paintBits(dt: number): void {
    const g = this.fx.clear().setDepth(this.phase === 'loot' ? 3050 : 2000);
    for (const b of this.bits) {
      b.life -= dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.floor !== undefined && b.y > b.floor) { b.y = b.floor; b.vx = b.vy = 0; b.g = 0; }
      if (b.life > 0) g.fillStyle(b.c, Math.min(1, (b.life / b.max) * 2)).fillRect(Math.round(b.x), Math.round(b.y), b.s, b.s);
    }
    this.bits = this.bits.filter((b) => b.life > 0);
  }
}
