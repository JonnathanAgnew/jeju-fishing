// Haenyeo reef dive, once a day: a basalt reef, a net to fill and a clock to do it in. WASD, arrows or
// the mouse to swim; hold Space or the mouse button by a shell and let go on the gold to pry it loose.
// Come up for a breath as often as you like. The dive ends when the clock does (or when you finish at
// the surface) and the net is yours to sell or keep for the grill; run out of air below and it is lost.
// Rules: systems/ReefDive.ts. Tuning: config/reefData.ts. Money and save rules: systems/PierActivities.ts.
import Phaser from 'phaser';
import { BREATH, DIVE, JELLY, LOOT, PRY, REEF, SWIM, type ReefKind } from '../config/reefData';
import { attachBackdrop, backdropModule, showArt } from '../render3d/backdrop';
import type { ReefState } from '../render3d/MinigameBackdrops3D';
import { state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { beginDaily, payDaily, playedToday, stockReef } from '../systems/PierActivities';
import { ReefDive, type DiveEvent, type ReefItem } from '../systems/ReefDive';
import { ReefOverlay, type Sorting } from '../ui/dom/reefOverlay';
import { ensureCritters, itemFrame, jellyFrame, netKey } from '../ui/reef/critterArt';
import { Diver, type DiverPose } from '../ui/reef/diverArt';
import { Reef } from '../ui/reef/reefArt';
import { asHud } from '../ui/hud';
import { onAction, padStick, setSteps } from '../ui/actions';
import { guardCard, LeaveCard, padCap, type Words } from '../ui/dom/pierPad';
import { Steering } from '../ui/steering';
import { goTo, text } from '../ui/widgets';

const REEF_3D = backdropModule<ReefState>(() => import('../render3d/MinigameBackdrops3D').then((m) => m.ReefBackdrop3D));
const VIEW_W = 480, VIEW_H = 270, FLOAT_Y = REEF.water + 1, FLOAT_GAP = 25;
const CARD_GUARD = 0.35; // seconds a new card ignores a press meant for a shell
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const turn = (a: number, b: number, k: number) => a + (((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * k;

type Phase = 'ready' | 'dive' | 'rise' | 'blackout' | 'summary';
interface Loose { img: Phaser.GameObjects.Image; u: number; dur: number; x: number; y: number; vx: number; vy: number; home: boolean; }

export class ReefDiveScene extends Phaser.Scene {
  private ui!: ReefOverlay;
  private reef!: Reef;
  private sim!: ReefDive;
  private diver!: Diver;
  private ring!: Phaser.GameObjects.Graphics;
  private shade!: Phaser.GameObjects.Rectangle;
  private items = new Map<ReefItem, Phaser.GameObjects.Image>();
  private jellies: { bell: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }[] = [];
  private loose: Loose[] = [];
  private pops: { t: Phaser.GameObjects.Text; u: number }[] = [];
  private phase: Phase = 'ready';
  private u = 0;
  private t = 0;
  private steering!: Steering;
  private leaveCard!: LeaveCard;
  private stickRests = true; // the stick has been let go since the swim up was asked for
  private steer: 'keys' | 'mouse' | 'none' = 'none';
  private mouse = { x: 0, y: 0 }; // 0-1 across the canvas
  private nudge = 0; // mouse travel since the keys were let go
  private held = { key: false, mouse: false };
  private lift = 0; // 0 swimming .. 1 riding the swell, head out
  private gasp = 9; // seconds since the last breath began
  private quit = false; // finish as soon as the swim up arrives
  private begun = false;
  private paid = false;
  private leaving = false;
  private keep = { abalone: 0, uni: 0 };
  private pose!: DiverPose;
  private from = { x: 0, y: 0 };
  private beat = 0;
  private puffIn = 1;
  private ringOn = 0;
  private ringAt: ReefItem | null = null;
  private tolds = new Set<string>();
  private count: { from: number; to: number; u: number; set: (n: number) => void } | null = null;
  private still = false;
  private msgFor = 0;

  constructor() { super('ReefDive'); }

  create(): void {
    this.input.enabled = true;
    this.phase = 'ready'; this.u = this.t = this.beat = this.ringOn = this.msgFor = this.lift = 0; this.puffIn = 1; this.gasp = 9;
    this.steering = new Steering(this); this.leaveCard = new LeaveCard(this); this.stickRests = true; this.held = { key: false, mouse: false }; this.steer = 'none';
    this.begun = this.paid = this.leaving = this.quit = false;
    this.keep = { abalone: 0, uni: 0 };
    this.items = new Map(); this.jellies = []; this.loose = []; this.pops = []; this.count = null; this.ringAt = null; this.tolds.clear();
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (playedToday('reefDiveDay')) { this.leaving = true; goTo(this, 'UpgradeShop', { pier: true }); return; }

    this.cameras.main.fadeIn(300, 214, 246, 238);
    audio.setAmbient('day');
    ensureCritters(this);
    this.sim = new ReefDive();
    this.sim.y = FLOAT_Y;
    this.reef = new Reef(this);
    for (const i of this.sim.items) this.items.set(i, this.add.image(i.x, i.y, itemFrame(i.kind, 0)).setDepth(8));
    for (let k = 0; k < this.sim.jellies.length; k++) this.jellies.push({ glow: this.add.image(0, 0, 'reef-jelly-glow').setDepth(10).setBlendMode(Phaser.BlendModes.ADD), bell: this.add.image(0, 0, 'reef-jelly-0').setOrigin(0.5, 0.3).setDepth(16) });
    this.ring = asHud(this.add.graphics().setDepth(17));
    this.diver = new Diver(this, state.avatar, 14);
    this.pose = { mode: 'float', heading: -Math.PI / 2, roll: 1, look: 0, stroke: 0, kick: 0, effort: 0, lever: 0, haul: 0, t: 0, flash: false };
    this.shade = this.add.rectangle(-8, -8, VIEW_W + 16, VIEW_H + 16, 0x041a2e).setOrigin(0).setScrollFactor(0).setDepth(41).setAlpha(0);
    this.cameras.main.setScroll(this.camHome(), 0);

    this.ui = new ReefOverlay(this, { onLeave: () => this.stop(), onStart: () => this.start(), onMain: () => this.main(), onKeep: (k, n) => this.setKeep(k, n) });
    this.ui.showStart(state.reefLuxuryToppings);
    this.ui.air(this.sim.breath, 0, '');
    this.ui.clock(this.sim.left);
    this.bindInput();
    attachBackdrop<ReefState>(this, { module: REEF_3D, state: () => this.reef.flora(), on3d: (on) => { this.reef.in3d = on; showArt(this, this.reef.scenery, !on); } });
  }

  // ------------------------------------------------------------------ input

  private bindInput(): void {
    const release = () => { this.steering.clear(); this.held = { key: false, mouse: false }; this.steer = 'none'; };
    const aim = (e: PointerEvent) => { const r = this.game.canvas.getBoundingClientRect(); this.mouse = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
    const move = (e: PointerEvent) => {
      if (this.phase !== 'dive' || (e.pointerType === 'touch' && !this.held.mouse) || (!e.movementX && !e.movementY && e.pointerType !== 'touch')) return;
      aim(e);
      if (this.pushed) { this.nudge = 0; return; }
      this.nudge += Math.abs(e.movementX) + Math.abs(e.movementY);
      if (this.steer !== 'keys' || this.nudge > 40) this.steer = 'mouse'; // a bumped mouse doesn't take over from the keys
    };
    const down = (e: PointerEvent) => {
      if (e.target !== this.game.canvas || !this.sys.isActive() || e.button !== 0) return;
      if (this.phase === 'blackout') { this.skipBlackout(); return; }
      if (this.phase !== 'dive') return;
      aim(e); this.held.mouse = true;
      if (!this.pushed) this.steer = 'mouse';
      if (this.sim.homing) this.wake();
    };
    const up = (e: PointerEvent) => { if (e.button <= 0 || e.pointerType === 'touch') this.held.mouse = false; if (e.pointerType === 'touch' && this.steer === 'mouse') this.steer = 'none'; };
    const out = (e: MouseEvent) => { if (!e.relatedTarget && this.steer === 'mouse') this.steer = 'none'; }; // the cursor left the window
    const pageHide = (e: PageTransitionEvent) => { if (!e.persisted) this.settle(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    document.addEventListener('mouseout', out);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    window.addEventListener('pagehide', pageHide);
    const onCard = () => this.phase === 'ready' || this.phase === 'summary';
    setSteps(this, () => (this.leaving ? null : onCard() ? 'pier.card' : 'reef.dive'));
    guardCard(this, () => onCard() && this.u <= CARD_GUARD);
    onAction(this, (e) => {
      if (this.steering.hear(e)) { if (e.down && this.phase === 'dive') { e.prevent(); this.byHand(); } return; }
      if (e.id === 'pry') {
        if (!e.down) { this.held.key = false; e.prevent(); } // the press was already handled; don't also click a focused button
        else if (this.phase === 'dive') this.held.key = true;
        else if (this.phase === 'blackout') this.skipBlackout();
      } else if (!e.down) return;
      else if (e.id === 'main') this.ui.press();
      else if (e.id === 'swimUp') { if (this.phase === 'dive' && !this.sim.top && !this.sim.homing) this.stop(); }
      else if (e.id === 'leave') { if (e.device === 'pad' && this.phase === 'dive') this.askLeave(); else this.stop(); }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.removeEventListener('mouseout', out);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
      window.removeEventListener('pagehide', pageHide);
      audio.stopLoops();
      this.settle(); // whatever way we left, a net that made it up is paid for
      this.diver.destroy();
    });
  }

  // ------------------------------------------------------------------ money and exits

  private start(): void {
    if (this.phase !== 'ready' || this.leaving) return;
    this.begun = true;
    beginDaily('reefDiveDay');
    audio.splash(0.6); audio.bubbles(6);
    this.ui.started();
    this.sim.x = this.pos.x; this.sim.y = FLOAT_Y;
    this.reef.puff(this.sim.x, this.sim.y + 14, 18);
    this.setPhase('dive');
    this.say(window.matchMedia('(pointer: coarse)').matches ? 'Hold where you want to swim' : 'Swim down. Come up for air any time', 'hint', 4, ['Swim down. Come up for air any time']);
  }

  private get n(): Record<ReefKind, number> { const c = { uni: 0, abalone: 0, pearl: 0 }; for (const i of this.sim.haul) c[i.kind]++; return c; }
  private get cash(): number {
    const { uni, abalone } = this.n;
    return this.sim.haul.reduce((s, i) => s + (i.kind === 'pearl' ? i.cash : 0), 0) + (uni - this.keep.uni) * LOOT.uni.cash[0] + (abalone - this.keep.abalone) * LOOT.abalone.cash[0];
  }
  /** The net counts unless the air ran out. (Closed mid-dive: if there was air to get up, or until the clock ended.) */
  private get banked(): boolean { return this.sim.over ? this.sim.over === 'safe' : this.sim.canMakeIt || this.sim.safeToStay; }

  /** Sell and stock the haul, exactly once, however the scene ends. */
  private settle(): boolean {
    if (this.paid || !this.begun) return false;
    this.paid = true;
    if (!this.banked || !this.sim.haul.length) return false;
    const cash = this.cash;
    if (this.keep.abalone || this.keep.uni) stockReef(this.keep.abalone, this.keep.uni);
    if (cash > 0) payDaily(cash);
    return true;
  }

  private sorting(): Sorting { const { uni, abalone } = this.n; return { uni, abalone, pearls: this.sim.haul.filter((i) => i.kind === 'pearl').map((i) => i.cash), keep: this.keep, pantry: this.pantry, cash: this.cash }; }
  private pantry = { abalone: 0, uni: 0 };
  private setKeep(k: 'abalone' | 'uni', by: number): void {
    if (this.paid || this.phase !== 'summary') return;
    const v = Math.max(0, Math.min(this.n[k], this.keep[k] + by));
    if (v === this.keep[k]) return;
    this.keep[k] = v;
    audio.click();
    this.ui.sorting(this.sorting());
  }

  /** The card's one button: sell and stock, then (by itself, or on a second press) back to the harbor. */
  private main(): void {
    if (this.leaving || this.phase !== 'summary') return;
    const from = state.money, cash = this.cash;
    if (!this.settle()) { this.exit(); return; }
    if (cash) audio.coin(); else audio.chime();
    const set = this.ui.paid(cash, this.keep.abalone + this.keep.uni);
    set(from);
    this.count = { from, to: state.money, u: 0, set };
  }

  /**
   * Escape / the corner button. Before the dive today's go is kept. Under water the diver swims straight
   * up for a breath (a second press also finishes there); at the surface it ends the dive with the net kept.
   */
  private stop(): void {
    if (this.leaving) return;
    if (this.phase === 'ready' || this.phase === 'summary') { this.exit(); return; }
    if (this.phase === 'blackout') { this.skipBlackout(); return; }
    if (this.phase !== 'dive') return;
    audio.click();
    if (this.sim.top) this.finish();
    else if (this.sim.homing) { this.quit = true; this.say('Finishing at the surface'); }
    else { this.swimHome(); this.say('Swimming up'); }
  }
  private askLeave(): void {
    audio.click();
    this.held = { key: false, mouse: false };
    const up = this.sim.top;
    this.leaveCard.ask({
      title: 'Finish the dive?', text: up ? 'You keep what is in your net, and today\'s dive is over.' : 'You swim up with your net, and today\'s dive is over.', stay: 'Keep diving', leave: 'Finish the dive',
    }, () => {
      if (this.sim.top) { this.finish(); return; }
      this.swimHome();
      this.quit = true;
      this.say('Finishing at the surface');
    });
  }
  private swimHome(): void { this.sim.homing = true; this.stickRests = false; this.sim.unlatch(); }

  private get pushed(): boolean { const { x, y } = this.steering.push; return !!(x || y); }
  /** The keys, the D-pad or the stick lead from here, not the mouse. */
  private byHand(): void { this.nudge = 0; this.steer = 'keys'; if (this.sim.homing) this.wake(); }
  /** Steering again takes over from the swim up. */
  private wake(): void { this.sim.homing = this.quit = false; this.say(''); }
  private finish(): void { this.sim.finish(); if (this.sim.over) this.home(); }

  private exit(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.settle();
    audio.click();
    this.cameras.main.resetFX(); // a fade-out is ignored while the opening fade-in still runs
    goTo(this, 'UpgradeShop', { pier: true });
  }

  // ------------------------------------------------------------------ loop

  private pos = { x: REEF.startX, y: FLOAT_Y };
  private setPhase(p: Phase): void { this.phase = p; this.u = 0; }
  private say(s: string, tone: 'hint' | 'good' | 'warn' = 'hint', secs = 4, pad?: Words): void { this.ui.message(s, tone, pad); this.msgFor = secs; }
  private tell(id: string, s: string, tone: 'hint' | 'good' | 'warn' = 'hint', secs = 4, pad?: Words): void { if (!this.tolds.has(id)) { this.tolds.add(id); this.say(s, tone, secs, pad); } }

  update(_t: number, dms: number): void {
    if (!this.sim || !this.ui || !this.diver?.img.active || (this.leaving && !this.begun) || this.leaveCard.open) return;
    const dt = Math.min(dms / 1000, 0.05);
    this.t += dt; this.u += dt;
    if (this.msgFor > 0 && (this.msgFor -= dt) <= 0) this.ui.message('');
    if (this.phase === 'ready') { this.pos = { x: this.reef.tewak.x + FLOAT_GAP, y: FLOAT_Y + this.reef.swell(this.reef.tewak.x + FLOAT_GAP, this.t) }; this.pose.mode = 'float'; } else if (this.phase === 'dive') this.runDive(dt);
    else if (this.phase === 'rise') this.runRise(dt);
    else if (this.phase === 'blackout') this.runBlackout(dt);
    else this.bob(dt);
    if (this.count) {
      const c = this.count;
      c.u += dt / 0.8;
      c.set(Math.round(mix(c.from, c.to, 1 - (1 - Math.min(1, c.u)) ** 3)));
      if (c.u > 2.4) { this.count = null; this.exit(); }
    }
    this.moveCamera(dt);
    const up = this.phase === 'ready' || this.phase === 'summary' || (this.phase === 'rise' && this.pose.mode === 'float');
    this.reef.update(this.t, dt, this.pos, up, this.still);
    this.paintReefLife();
    this.paintDiver(dt);
    this.paintRing(dt);
    this.paintLoose(dt);
  }

  private runDive(dt: number): void {
    const s = this.sim;
    let sx = 0, sy = 0;
    const push = this.steering.push, tilted = padStick(this, 'L');
    if (!tilted.x && !tilted.y) this.stickRests = true;
    else if (!s.homing || this.stickRests) this.byHand();
    if (this.steer === 'keys') { sx = push.x; sy = push.y; } else if (this.steer === 'mouse') {
      const cam = this.cameras.main, dx = cam.scrollX + this.mouse.x * VIEW_W - s.x, dy = cam.scrollY + this.mouse.y * VIEW_H - s.y, d = Math.hypot(dx, dy);
      const k = Math.max(0, Math.min(1, (d - SWIM.stopAt) / SWIM.slowAt));
      sx = (dx / (d || 1)) * k; sy = (dy / (d || 1)) * k;
    }
    const had = s.latched;
    for (const e of s.step(dt, sx, sy, this.steer === 'keys', this.held.key || this.held.mouse)) this.onEvent(e);
    if (this.phase !== 'dive') return;
    this.ride(dt);
    this.ui.corner(s.top ? 'finish' : s.homing ? 'homing' : 'up');
    if (!had && !s.latched && s.near()) this.tell('near', window.matchMedia('(pointer: coarse)').matches ? 'Hold, then let go on the gold' : 'Hold Space or the mouse button, let go on the gold', 'hint', 5, ['Hold', padCap('reef.dive/pry'), 'and let go on the gold']);

    // How the air is doing against the swim up, unless the clock will end the dive first.
    const spare = s.top || s.safeToStay ? Infinity : s.breath - s.need, warn = spare < BREATH.warn, late = spare < 0;
    this.ui.air(s.breath, s.top || s.safeToStay ? 0 : s.need, s.breathing ? 'fill' : late ? 'late' : warn ? 'warn' : '');
    this.ui.clock(s.left);
    if (Math.ceil(s.left) !== Math.ceil(s.left + dt) && s.left < 5) audio.rhythmCue();
    if (warn) {
      this.beat -= dt;
      if (this.beat <= 0) { this.beat = late ? 0.6 : 0.95; audio.heartbeat(); }
      if (!s.homing) { if (late) this.tell('late', 'Out of spare air. Straight up!', 'warn', 4); else this.tell('turn', 'Go up for a breath now. That is just enough air', 'warn', 5); }
    } else if (s.left < DIVE.low) this.tell('low', s.safeToStay ? 'Almost time. You have air to the end, so keep prying' : 'Almost time. The float line brings you up', 'hint', 4);
    const dark = warn ? Math.min(1, 0.3 + Math.max(0, BREATH.warn - spare) * 0.16) + (this.still ? 0 : Math.max(0, this.beat - 0.45) * 0.3) : 0;
    this.reef.vignette.setAlpha(this.reef.vignette.alpha + (dark - this.reef.vignette.alpha) * Math.min(1, dt * 5));
    if (s.top) return;
    if ((this.puffIn -= dt) <= 0) { this.puffIn = 2.4 + Math.random() * 2; this.puffMouth(3); audio.bubbles(2); }
  }

  /** Where the diver shows: in the water, or up on the swell with a hop on the way through. */
  private ride(dt: number): void {
    const s = this.sim;
    this.gasp += dt;
    this.lift += ((s.top ? 1 : 0) - this.lift) * Math.min(1, dt * 12);
    const hop = this.still ? 0 : Math.sin(Math.min(1, this.gasp / 0.45) * Math.PI) * 9;
    this.pos = { x: s.x, y: mix(s.y, FLOAT_Y + this.reef.swell(s.x, this.t), this.lift) - hop * this.lift };
  }

  private puffMouth(n: number): void { const a = this.pose.heading; this.reef.puff(this.pos.x + Math.cos(a) * 17, this.pos.y + Math.sin(a) * 17, n); }

  private onEvent(e: DiveEvent): void {
    const s = this.sim;
    if (e.type === 'latch') audio.pry(false);
    if (e.type === 'tap' || e.type === 'slip' || e.type === 'clean') {
      if (!e.item.taken) audio.pry(false);
      this.reef.puff(e.item.x, e.item.y, e.type === 'clean' ? 5 : 2);
      if (e.type === 'clean') this.pop(e.item.x, e.item.y - 20, 'Clean!', 0xffe48a);
    }
    if (e.type === 'free') {
      const i = e.item, img = this.items.get(i)!;
      audio.pry(true);
      if (i.kind === 'pearl') { audio.perfect(); this.pop(i.x, i.y - 32, `Pearl! $${i.cash}`, 0xffe6f6, 1.5); this.tell('pearl', 'A pearl! Bring it up safely', 'good', 5); } else audio.chime();
      this.items.delete(i);
      img.setTexture(netKey(i.kind)).setRotation(0).setDepth(15);
      this.loose.push({ img, u: 0, dur: 0.5, x: i.x, y: i.y, vx: 0, vy: 0, home: true });
      this.reef.puff(i.x, i.y, 10);
      this.ui.net(i.kind, this.n[i.kind]);
      if (s.haul.length === 1) this.tell('first', 'In the net. The coral part of the air bar is your swim up', 'good', 6);
      if (s.haul.length === 9) this.tell('full', 'Quite a net. Mind your air', 'good');
    }
    if (e.type === 'sting') {
      audio.zap(); this.ui.sting(JELLY.cost);
      this.puffMouth(12);
      if (!this.still) this.cameras.main.shake(180, 0.0035);
      this.tell('sting', 'Stung! Keep clear of the glow', 'warn', 3);
    }
    if (e.type === 'breath') this.breathe();
    if (e.type === 'timeup') this.home();
    if (e.type === 'blackout') this.blackout();
  }

  /** Head out of the water: the whistling sumbisori breath, and the air bar fills. */
  private breathe(): void {
    this.gasp = 0;
    // The swim up is done: an old mouse position must not pull the diver straight back down.
    if (this.steer === 'mouse') this.steer = 'none';
    audio.splash(0.5); audio.sumbisori();
    this.reef.splash(this.sim.x, this.still ? 8 : 34);
    this.reef.puff(this.sim.x, this.sim.y + 16, 9);
    if (this.quit) { this.finish(); return; }
    this.tell('breath', 'Sumbisori, the diver\'s whistling breath. Dive again, or finish here', 'good', 5);
  }

  /** The dive is over with the net kept, from the surface or up the float line when the clock ends. */
  private home(): void {
    this.from = { ...this.pos };
    this.held = { key: false, mouse: false };
    this.ringAt = null;
    this.setPhase('rise');
    this.ui.over(); this.ui.air(this.sim.breath, 0, ''); this.ui.clock(this.sim.left);
    if (this.sim.left <= 0 && !this.sim.top) { this.say('Time. The float line brings you up', 'good', 3); audio.bubbles(6); } else audio.chime();
  }
  private runRise(dt: number): void {
    const deep = Math.max(0, this.from.y - FLOAT_Y), dur = 0.9 + Math.min(1.1, deep / 300), k = ease(this.u / dur), x = this.reef.tewak.x + FLOAT_GAP, was = this.pose.mode;
    this.pos = { x: mix(this.from.x, x, k), y: mix(this.from.y, FLOAT_Y + this.reef.swell(x, this.t), k) };
    this.pose.mode = deep > 20 && k < 0.97 ? 'swim' : 'float';
    if (was === 'swim' && this.pose.mode === 'float') { audio.splash(0.5); audio.sumbisori(); this.reef.splash(x, this.still ? 8 : 34); }
    this.reef.vignette.setAlpha(Math.max(0, this.reef.vignette.alpha - dt * 1.4));
    if (this.u > dur * 0.6) this.reef.setFill(this.sim.haul.length);
    if (this.u > dur + 0.35) this.showSummary();
  }

  private blackout(): void {
    this.from = { ...this.pos };
    this.held = { key: false, mouse: false };
    this.ringAt = null;
    this.setPhase('blackout');
    this.ui.air(0, 0, 'late'); this.ui.corner('skip');
    this.say('The float line has you', 'hint', 3);
    audio.bubbles(8);
    this.sim.haul.forEach((i, k) => this.loose.push({ img: this.add.image(this.sim.x, this.sim.y, netKey(i.kind)).setDepth(15), u: 0, dur: 2.6, x: this.sim.x, y: this.sim.y + 6, vx: (k - this.sim.haul.length / 2) * 20 + (Math.random() - 0.5) * 16, vy: 14 + Math.random() * 16, home: false }));
  }
  private runBlackout(dt: number): void {
    const k = ease((this.u - 0.5) / 2.1);
    this.pos = { x: mix(this.from.x, this.reef.tewak.x + FLOAT_GAP, k), y: mix(this.from.y, FLOAT_Y, k) };
    this.pose.mode = k > 0.97 ? 'float' : 'limp';
    this.reef.vignette.setAlpha(Math.min(1, this.reef.vignette.alpha + dt * 2) * (1 - ease((this.u - 2.2) / 0.6)));
    this.shade.setAlpha(0.72 * ease(this.u / 0.6) * (1 - ease((this.u - 1.9) / 0.8)));
    if (this.u > 2.9) this.skipBlackout();
  }
  private skipBlackout(): void {
    if (this.phase !== 'blackout') return;
    for (const l of this.loose) l.img.destroy();
    this.loose = [];
    this.shade.setAlpha(0); this.reef.vignette.setAlpha(0);
    this.pos = { x: this.reef.tewak.x + FLOAT_GAP, y: FLOAT_Y };
    audio.splash(0.4); audio.sumbisori();
    this.showSummary();
  }
  private bob(dt: number): void {
    const x = this.reef.tewak.x + FLOAT_GAP;
    this.pos = { x, y: FLOAT_Y + this.reef.swell(x, this.t) };
    this.pose.mode = 'float';
    this.reef.vignette.setAlpha(Math.max(0, this.reef.vignette.alpha - dt * 2));
  }

  private showSummary(): void {
    if (this.phase === 'summary') return;
    this.setPhase('summary');
    this.pantry = { ...state.reefLuxuryToppings };
    const left = this.farSide;
    if (this.sim.over === 'blackout') this.ui.showBlackout(this.sim.haul.length, left);
    else if (!this.sim.haul.length) this.ui.showEmpty(left);
    else { this.ui.showSorting(this.sorting(), left); audio.chime(); }
  }

  /** Scroll that puts the float in the open third of the screen, beside a card. */
  private camHome(): number { return Math.max(0, Math.min(REEF.width - VIEW_W, Math.round(this.reef.tewak.x - (this.farSide ? 345 : 92)))); }
  /** Too far right to stand on the left of the screen: the card goes left instead. */
  private get farSide(): boolean { return this.reef.tewak.x > REEF.width - VIEW_W + 92; }
  private camX = 0; private camY = 0;
  private moveCamera(dt: number): void {
    const c = this.cameras.main, under = this.phase === 'dive' || this.phase === 'blackout' || (this.phase === 'rise' && this.pose.mode === 'swim');
    if (this.phase === 'ready') { this.camX = this.camHome(); this.camY = 0; } else {
      const v = this.sim, look = this.phase === 'dive' ? 0.55 : 0;
      const tx = under ? this.pos.x - VIEW_W / 2 + v.vx * look : this.camHome(), ty = under ? this.pos.y - VIEW_H * 0.5 + v.vy * look * 0.9 : 0, k = 1 - Math.exp(-dt * (under ? 3.4 : 2.6));
      this.camX += (Math.max(0, Math.min(REEF.width - VIEW_W, tx)) - this.camX) * k;
      this.camY += (Math.max(0, Math.min(REEF.height - VIEW_H, ty)) - this.camY) * k;
    }
    c.setScroll(Math.round(this.camX * 2) / 2, Math.round(this.camY * 2) / 2);
  }

  // ------------------------------------------------------------------ drawing

  private paintReefLife(): void {
    const near = this.phase === 'dive' ? this.sim.latched ?? this.sim.near() : null;
    for (const [i, img] of this.items) {
      const j = i.shake > 0 && !this.still ? Math.round(Math.sin(this.t * 60) * i.shake * 1.6) : 0, lift = Math.round(i.progress * 3);
      img.setTexture(itemFrame(i.kind, this.t + i.x)).setRotation(i.nx ? (i.nx * Math.PI) / 2 : 0).setPosition(i.x + (i.nx ? i.nx * (3 + lift) : j), i.y - (i.nx ? -j : 3 + lift));
      if (i === near) img.setTint(0xffffff); else img.setTint(0xe4f2ee);
    }
    this.sim.jellies.forEach((j, k) => {
      const v = this.jellies[k], pulse = 0.5 + 0.5 * Math.sin(this.t * 4.7 + j.ph * 6);
      v.bell.setTexture(jellyFrame(this.t, j.ph)).setPosition(Math.round(j.x), Math.round(j.y));
      v.glow.setPosition(Math.round(j.x), Math.round(j.y + 2)).setAlpha(0.65 + 0.35 * pulse);
    });
  }

  private paintDiver(dt: number): void {
    const p = this.pose, s = this.sim, speed = this.phase === 'dive' ? Math.hypot(s.vx, s.vy) : 0, latched = this.phase === 'dive' ? s.latched : null;
    p.t = this.t;
    p.haul = this.phase === 'dive' ? s.haul.length : 0;
    p.effort += (Math.min(1, speed / 62) - p.effort) * Math.min(1, dt * 5);
    const before = p.stroke;
    p.stroke = (p.stroke + dt * (0.3 + 0.62 * p.effort)) % 1;
    if (p.stroke < before && p.effort > 0.35 && this.phase === 'dive' && !latched) { audio.swim(); this.reef.puff(this.pos.x, this.pos.y, 1); }
    const drive = p.stroke > 0.3 && p.stroke < 0.8 ? 1 : 0.45; // kick hard after the pull, then glide
    p.kick += dt * (2 + 11 * p.effort * drive);
    p.flash = s.immune > JELLY.immune - 0.16 && this.phase === 'dive';
    let head = p.heading, face = p.roll >= 0 ? 1 : -1, look: number;
    if (this.phase === 'dive' && latched) {
      p.mode = 'pry';
      const dx = latched.x - s.x, dy = latched.y - s.y;
      head = Math.atan2(dy, dx); if (Math.abs(dx) > 4) face = Math.sign(dx);
      p.aim = { x: dx * 0.86, y: dy * 0.86 };
      p.lever = s.holding ? Math.min(1, s.sweep * 1.2) : 0;
      if (s.holding && !this.still) p.lever += Math.sin(this.t * 38) * 0.08 * s.sweep;
      look = head;
    } else if (this.phase === 'dive' && !s.top) {
      p.mode = 'swim';
      if (Math.abs(s.vx) > 12) face = Math.sign(s.vx);
      head = speed > 13 ? Math.atan2(s.vy, s.vx) : face > 0 ? -0.3 : Math.PI + 0.3;
      look = head - face * 0.12;
    } else if (p.mode === 'swim' && this.phase === 'rise') { head = look = -Math.PI / 2; } else {
      if (this.phase === 'dive') p.mode = 'float';
      head = p.mode === 'limp' ? -Math.PI / 2 + 0.5 : -Math.PI / 2; face = 1; look = p.mode === 'limp' ? -0.9 : Math.sin(this.t * 0.7) * 0.08;
    }
    p.heading = turn(p.heading, head, Math.min(1, dt * (latched ? 10 : 7)));
    p.look = turn(p.look, look, Math.min(1, dt * 9));
    p.roll += Math.max(-dt * 6, Math.min(dt * 6, face - p.roll));
    this.diver.draw(p);
    this.diver.img.setPosition(Math.round(this.pos.x), Math.round(this.pos.y)).setAlpha(this.phase === 'dive' && s.immune > 0 && !p.flash && Math.floor(this.t * 14) % 2 ? 0.55 : 1);
  }

  /** The pry ring: gold where to let go, a white hand sweeping round while the button is down. */
  private paintRing(dt: number): void {
    const g = this.ring.clear(), s = this.sim, i = this.phase === 'dive' ? s.latched ?? s.near() : null;
    if (i) this.ringAt = i;
    this.ringOn += ((i ? 1 : 0) - this.ringOn) * Math.min(1, dt * 12);
    const at = this.ringAt;
    if (!at || this.ringOn < 0.05) return;
    const cx = at.x + at.nx * 3, cy = at.y - (at.nx ? 0 : 3), busy = s.latched === at, r = (at.kind === 'pearl' ? 22 : 19) + (1 - this.ringOn) * 8, [a, b] = PRY.gold, N = 132;
    const dot = (f: number, rr: number, c: number, al: number, w = 1) => { const q = f * Math.PI * 2 - Math.PI / 2; g.fillStyle(c, al * this.ringOn).fillRect(Math.round((cx + Math.cos(q) * rr) * 2) / 2 - w / 2, Math.round((cy + Math.sin(q) * rr) * 2) / 2 - w / 2, w, w); };
    for (let k = 0; k < N; k++) {
      const f = k / N, gold = f >= a && f <= b;
      for (let e = -2; e <= 2; e++) dot(f, r + e, Math.abs(e) === 2 ? 0x06202e : gold ? 0xffc93c : 0x0e4a5c, gold ? 1 : busy ? 0.85 : 0.55, 1.5);
      if (gold && !busy) dot(f, r, 0xfff0a8, 0.8);
      if (busy && s.holding && f <= s.sweep) { const hot = f >= a && f <= b; dot(f, r - 0.5, hot ? 0xffffff : 0xd8fff4, 1, 2); }
    }
    if (busy && s.holding) for (let e = -4; e <= 4; e++) dot(s.sweep, r + e, Math.abs(e) > 3 ? 0x06202e : 0xffffff, 1, 2);
    // How loose it is: pips under the ring.
    const need = LOOT[at.kind].clean, have = at.progress * need;
    if (busy || at.progress > 0) for (let k = 0; k < need; k++) {
      const x = Math.round(cx - (need * 7) / 2 + k * 7), y = Math.round(cy + r + 5), w = Math.round(5 * Math.max(0, Math.min(1, have - k)));
      g.fillStyle(0x06202e, 0.9 * this.ringOn).fillRect(x - 1, y - 1, 7, 5).fillStyle(0x0e4a5c, this.ringOn).fillRect(x, y, 5, 3);
      if (w) g.fillStyle(0xffd75a, this.ringOn).fillRect(x, y, w, 3);
    }
  }

  private pop(x: number, y: number, s: string, color: number, scale = 1.15): void { this.pops.push({ t: text(this, x, y, s, { color, scale, bold: true, origin: [0.5, 0.5], depth: 30, shadow: true }), u: 0 }); }

  private paintLoose(dt: number): void {
    for (const p of this.pops) { p.u += dt; p.t.y -= dt * 16 * Math.max(0, 1 - p.u); p.t.setAlpha(p.u > 0.8 ? Math.max(0, 1 - (p.u - 0.8) * 3) : 1); if (p.u > 1.2) p.t.destroy(); }
    this.pops = this.pops.filter((p) => p.u <= 1.2);
    for (const l of this.loose) {
      l.u += dt;
      const k = Math.min(1, l.u / l.dur);
      if (l.home) { // from the rock into the hip net
        const a = this.pose.heading, tx = this.pos.x - Math.cos(a) * 9, ty = this.pos.y - Math.sin(a) * 9 + 5, q = ease((k - 0.25) / 0.75);
        l.img.setPosition(Math.round(mix(l.x, tx, q)), Math.round(mix(l.y - Math.min(1, k * 4) * 12, ty, q))).setScale(k > 0.8 ? 0.6 : 1);
      } else { l.x += l.vx * dt; l.y += l.vy * dt; l.vx *= 1 - dt; l.img.setPosition(Math.round(l.x), Math.round(l.y)).setAlpha(1 - k * k).setRotation(this.still ? 0 : Math.round(k * l.vx * 0.2) * 0.2); }
      if (k >= 1) l.img.destroy();
    }
    this.loose = this.loose.filter((l) => l.u < l.dur);
  }
}
