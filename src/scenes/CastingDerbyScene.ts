// Harbor Casting Derby: three floating rings, near to far, up to three casts at each, with Kwame, Layla and Kenji
// casting beside you. Hold Space or the left button and let go to set the power, press once more to set the angle.
// Every 7th day your score wins a purse. Practice is any ring, no limit, no rivals and nothing saved.
// Rules and flight: systems/DerbyCast.ts and DerbyRivals.ts. Tuning: config/derbyData.ts. Money: systems/PierActivities.ts.
import Phaser from 'phaser';
import { SKIN_TONES } from '../config/avatarData';
import { CAST, DERBY_EVERY, RINGS } from '../config/derbyData';
import { RENDER_ZOOM } from '../config/gameConfig';
import { attachBackdrop, backdropModule, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { DerbyState } from '../render3d/MinigameBackdrops3D';
import { state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { DerbyRound, arcAt, calmPower, fillAfter, fillFor, medalFor, powerAt, tri, type CastResult, type DerbyMode } from '../systems/DerbyCast';
import { DerbyRivals } from '../systems/DerbyRivals';
import { beginDaily, derbyOpen, settleDerby } from '../systems/PierActivities';
import { makeAvatar } from '../ui/avatarArt';
import { ROD_COLORS } from '../ui/boatArt';
import { drawAimLine, drawArm, drawBobber, drawLine, drawMarker, drawRing, drawRod, drawSmear, type Box, type Pt } from '../ui/derby/castArt';
import { Port } from '../ui/derby/portArt';
import { RivalCrew } from '../ui/derby/rivalArt';
import { DECK, project, screenDir } from '../ui/derby/view';
import { DerbyOverlay } from '../ui/dom/derbyOverlay';
import { asHud } from '../ui/hud';
import { onAction, rumble, setSteps } from '../ui/actions';
import { guardCard, LeaveCard, padCap, type Words } from '../ui/dom/pierPad';
import { goTo } from '../ui/widgets';

const DERBY_3D = backdropModule<DerbyState>(() => import('../render3d/MinigameBackdrops3D').then((m) => m.DerbyBackdrop3D));
const WHIP = 0.2; // seconds from the angle press to the bobber leaving the rod
const SHOW = 0.8; // a landing stays on show this long
const REEL = 0.4;
const CARD_GUARD = 0.35; // seconds a new card ignores a press meant for the rod

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => { const u = clamp01(v); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Phase = 'menu' | 'ready' | 'power' | 'arc' | 'whip' | 'flight' | 'landed' | 'reel' | 'summary';
interface Bit { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; c: number; s: number; }
interface Ripple { x: number; z: number; u: number; size: number; }

export class CastingDerbyScene extends Phaser.Scene {
  private ui!: DerbyOverlay;
  private port!: Port;
  private set3d!: BackdropHandle<DerbyState>;
  private round!: DerbyRound;
  private rivals: DerbyRivals | null = null; // null in practice
  private crew!: RivalCrew;
  private leaveCard!: LeaveCard;
  private me!: Phaser.GameObjects.Sprite;
  private bay!: Phaser.GameObjects.Graphics; // rings, ripples
  private aimG!: Phaser.GameObjects.Graphics;
  private markG!: Phaser.GameObjects.Graphics;
  private rod!: Phaser.GameObjects.Graphics;
  private air!: Phaser.GameObjects.Graphics; // line, bobber, spray
  private phase: Phase = 'ready';
  private u = 0; // seconds in this phase
  private t = 0;
  private derby = false; // a purse is waiting today
  private begun = false; // a cast has left the rod
  private leaving = false;
  private still = false;
  private holder: 'key' | 'mouse' | null = null;
  private fill = 0; // how full the power tube is; powerAt() of it is the cast's power
  private arc = 0.5;
  private tip: Pt = { x: 0, y: 0 };
  private from: Pt = { x: 0, y: 0 };
  private trail: Pt[] = [];
  private bits: Bit[] = [];
  private ripples: Ripple[] = [];
  private rest: { x: number; z: number; ring: number; at: { x: number; z: number } } | null = null; // the bobber on the water; on a ring it rides along
  private landed!: CastResult; // the last cast
  private marker: { x: number; z: number } | null = null;
  /** What each ring covers on screen this frame, in world pixels. The smoke run holds the selector against it. */
  private ringBoxes: Box[] = [];
  private flash = [0, 0, 0];
  private slow = 1;
  private freeze = 0;
  private count: { from: number; to: number; u: number; set: (n: number) => void } | null = null;

  constructor() { super('CastingDerby'); }

  create(): void {
    this.input.enabled = true;
    this.t = 0; this.leaving = false; this.count = null;
    this.derby = derbyOpen();
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.cameras.main.fadeIn(300, 240, 248, 240);
    audio.setAmbient('day');
    this.port = new Port(this, this.derby, this.still);
    this.crew = new RivalCrew(this, this.still);
    this.set3d = attachBackdrop<DerbyState>(this, { module: DERBY_3D, state: () => ({ festive: this.port.festive, rivals: this.crew.out }), on3d: (on) => { this.port.in3d = on; showArt(this, this.port.scenery, !on); } });
    this.bay = this.add.graphics().setDepth(4);
    this.aimG = asHud(this.add.graphics().setDepth(3.9));
    this.markG = asHud(this.add.graphics().setDepth(4.1));
    const at = project(0, 0, DECK);
    this.me = makeAvatar(this, at.x, at.y).setDepth(15);
    this.rod = this.add.graphics().setDepth(16);
    this.air = this.add.graphics().setDepth(18);
    this.ui = new DerbyOverlay(this, { onMode: (m) => this.play(m), onLeave: () => this.stop(), onMain: () => this.main(), onAgain: () => this.again(), onFreshWind: () => this.freshWind() }, this.still);
    this.leaveCard = new LeaveCard(this);
    this.menu();
    this.bindInput();
  }

  /** The start card with the two modes. */
  private menu(): void {
    this.reset('best3');
    this.setPhase('menu');
    this.ui.showStart({ purse: this.derby, best: state.derbyBestScore, nextDay: this.nextDerby });
  }
  private get nextDerby(): number { return (Math.floor(state.day / DERBY_EVERY) + 1) * DERBY_EVERY; }

  private play(mode: DerbyMode): void {
    if (this.leaving || this.phase !== 'menu') return;
    audio.click();
    this.begin(mode);
  }
  private begin(mode: DerbyMode): void {
    this.reset(mode);
    this.ui.start(mode);
    this.ui.board(this.round);
    if (mode === 'best3') {
      this.rivals = DerbyRivals.forDay(this.round, state.day, state.derbyRounds);
      this.rivals.startRing(this.round.aim);
      this.crew.show(true);
      this.set3d.sync();
      this.showStandings();
    }
    if (mode === 'best3') this.toReady('Hold Space or the mouse, then let go', ['Hold', padCap('derby.cast/cast'), 'then let go']);
    else this.toReady('Point at a ring, hold and let go', ['Pick a ring', padCap('derby.cast/ringPrev'), padCap('derby.cast/ringNext'), 'then hold', padCap('derby.cast/cast')]);
  }

  /** A fresh round in place (playing again never restarts the scene). */
  private reset(mode: DerbyMode): void {
    this.round = mode === 'best3' ? DerbyRound.forDay(state.day, state.derbyRounds) : new DerbyRound('practice');
    this.rivals = null;
    this.crew.show(false);
    this.set3d.sync();
    this.begun = false;
    this.u = 0; this.holder = null; this.fill = 0; this.arc = 0.5;
    this.trail = []; this.bits = []; this.ripples = []; this.rest = this.marker = null;
    this.flash = [0, 0, 0]; this.slow = 1; this.freeze = 0;
    this.showWind();
  }

  private showWind(fresh = false): void { this.ui.wind(this.round.wind, screenDir(this.round.wind.angle), fresh); }
  private showStandings(): void { if (this.rivals) this.ui.standings(this.rivals.standings(this.round.score)); }

  // ------------------------------------------------------------------ input

  private bindInput(): void {
    const cv = this.game.canvas;
    const pos = (e: PointerEvent): Pt => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * (cv.width / RENDER_ZOOM), y: ((e.clientY - r.top) / r.height) * (cv.height / RENDER_ZOOM) }; };
    const down = (e: PointerEvent) => {
      if (e.target !== cv || !this.sys.isActive() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (e.pointerType !== 'mouse') this.pick(pos(e));
      this.press('mouse');
    };
    const up = (e: PointerEvent) => { if (e.pointerType !== 'mouse' || e.button === 0) this.release('mouse'); };
    const move = (e: PointerEvent) => { if (e.target === cv && e.pointerType === 'mouse' && (e.movementX || e.movementY)) this.pick(pos(e)); };
    const drop = () => this.cancel();
    const hidden = () => { if (document.hidden) this.cancel(); };
    const pageHide = (e: PageTransitionEvent) => { if (!e.persisted) this.settle(); };
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointercancel', drop);
    window.addEventListener('blur', drop);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', pageHide);
    const onCard = () => this.phase === 'menu' || this.phase === 'summary';
    setSteps(this, () => (this.leaving ? null : onCard() ? 'pier.card' : 'derby.cast'));
    guardCard(this, () => onCard() && this.u <= CARD_GUARD);
    onAction(this, (e) => {
      if (e.id === 'cast') {
        if (e.down) this.press('key');
        else { e.prevent(); this.release('key'); } // the press was handled; don't also click a focused button
      } else if (!e.down) return;
      else if (e.id === 'main') this.ui.pressMain();
      else if (e.id === 'ringPrev' || e.id === 'ringNext') { e.prevent(); this.setAim(Math.max(0, Math.min(RINGS.length - 1, this.round.aim + (e.id === 'ringNext' ? 1 : -1)))); }
      else if (e.id === 'ring') this.setAim(e.index);
      else if (e.id === 'newWind') this.freshWind();
      else if (e.id === 'leave') { if (e.device === 'pad' && !onCard()) this.askLeave(); else this.stop(); }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointercancel', drop);
      window.removeEventListener('blur', drop);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', pageHide);
      audio.stopLoops();
      this.settle(); // whatever way we left, the best casts so far are scored and paid
    });
  }

  /** Practice: face the ring nearest to a spot on screen. */
  private pick(p: Pt): void {
    if (this.phase !== 'ready' || this.round.mode !== 'practice' || p.y < 104 || p.y > 216 || p.x < 170) return;
    let best = this.round.aim, bd = 1e9;
    this.round.rings.forEach((r, i) => { const c = r.at(this.round.clock), q = project(c.x, c.z), d = Math.hypot(p.x - q.x, (p.y - q.y) * 1.8); if (d < bd) { bd = d; best = i; } });
    this.setAim(best);
  }
  private setAim(i: number): void {
    if (this.phase !== 'ready' || this.round.mode !== 'practice' || i === this.round.aim) return;
    this.round.face(i);
    this.showWind(true);
    audio.click();
  }
  private freshWind(): void {
    if (this.phase !== 'ready' || this.round.mode !== 'practice') return;
    audio.click();
    this.round.freshWind();
    this.showWind(true);
  }

  private press(by: 'key' | 'mouse'): void {
    if (this.leaving || this.holder) return;
    if (this.phase === 'ready') { this.holder = by; this.setPhase('power'); this.ui.selector.step('power'); this.ui.message('Let go to set the power'); return; }
    if (this.phase === 'arc' && this.u > 0.1) { this.holder = by; this.lockArc(); }
  }

  private release(by: 'key' | 'mouse'): void {
    if (this.holder !== by) return;
    this.holder = null;
    if (this.phase !== 'power') return;
    if (this.u < CAST.tapGrace) { this.toReady('Hold longer to load the rod'); return; }
    this.fill = fillAfter(this.u);
    this.ui.selector.power(this.fill);
    audio.click();
    this.setPhase('arc');
    this.ui.selector.step('arc');
    this.ui.message('Press again to set the angle', 'hint', ['Press', padCap('derby.cast/cast'), 'again to set the angle']);
  }

  /** The window lost focus: put the rod down, nothing is spent. */
  private cancel(): void {
    this.holder = null;
    if (this.phase === 'power' || this.phase === 'arc') this.toReady('Hold, then let go to set the power');
  }

  private lockArc(): void {
    this.arc = tri(this.u / CAST.arcSweep);
    this.ui.selector.arc(this.arc);
    audio.whoosh(this.fill);
    this.setPhase('whip');
    this.ui.selector.step('off');
    this.ui.message('');
  }

  // ------------------------------------------------------------------ flow

  private setPhase(p: Phase): void { this.phase = p; this.u = 0; }
  /** Ready for a cast. Without a message, the last landing's lesson stays up. */
  private toReady(msg?: string, pad?: Words): void {
    this.setPhase('ready');
    this.fill = 0;
    this.ui.selector.step('ready');
    if (msg) this.ui.message(msg, 'hint', pad);
  }

  update(_t: number, dms: number): void {
    if (!this.round || !this.ui || !this.me?.active || this.leaveCard.open) return;
    const real = Math.min(dms / 1000, 0.05);
    this.t += real;
    this.freeze = Math.max(0, this.freeze - real);
    const dt = this.freeze > 0 ? 0 : real * this.slow;
    this.u += dt;
    if (this.phase === 'flight') this.runFlight(dt); else this.round.update(real);
    this.runRivals(real);
    if (this.phase === 'power') { this.fill = fillAfter(this.u); this.ui.selector.power(this.fill); audio.ratchet(this.fill); }
    else if (this.phase === 'arc') { this.arc = tri(this.u / CAST.arcSweep); this.ui.selector.arc(this.arc); }
    else if (this.phase === 'whip' && this.u >= WHIP) this.letFly();
    else if (this.phase === 'landed' && this.u >= SHOW) this.setPhase('reel');
    else if (this.phase === 'reel') { audio.ratchet(0.8); if (this.u >= REEL) this.nextCast(); }
    if (this.phase === 'ready' || this.phase === 'power') this.ui.selector.calm(fillFor(calmPower(this.round.distanceTo())));
    this.ui.selector.update(this.t, real);
    if (this.phase === 'summary') this.runSummary(real);
    this.flash = this.flash.map((f) => Math.max(0, f - real * 1.6));
    this.port.update(this.t, real, this.round.wind);
    this.paintBay(real);
    this.paintAngler();
    this.paintAir(dt);
  }

  /** The rivals' quick-casts, on their own clock: nothing here waits for you or holds you up. */
  private runRivals(dt: number): void {
    if (this.rivals && this.phase !== 'summary') for (const e of this.rivals.update(dt)) {
      if (e.kind === 'throw') { this.crew.throw(e.rival, e.ring, e.cast); continue; }
      this.crew.splash(e.rival, e.cast);
      const at = this.round.rings[e.ring].at(this.round.clock), x = at.x + e.cast.dx, z = at.z + e.cast.dz;
      audio.splash(0.08);
      this.ripples.push({ x, z, u: 0, size: 1.9 });
      this.spray(x, z, 7, 0.55);
      this.showStandings();
    }
    this.crew.update(this.t, dt, this.round.rings, this.round.clock);
  }

  private letFly(): void {
    if (!this.begun) {
      this.begun = true;
      if (this.round.mode === 'best3') {
        state.derbyRounds += 1; // from the first cast on, so backing out before it can't fish for kinder rings
        if (this.derby) beginDaily('derbyDay');
        this.ui.setStarted();
      }
    }
    this.round.launch(powerAt(this.fill), arcAt(this.arc));
    this.from = { ...this.tip };
    this.trail = [];
    this.setPhase('flight');
  }

  private bobberAt(): Pt & { s: number } {
    const b = this.round.bobber(), p = project(b.x, b.z, b.y), k = ease((this.round.flight?.t ?? 1) / 0.35);
    return { x: mix(this.from.x, p.x, k), y: mix(this.from.y, p.y, k), s: p.s };
  }

  private runFlight(dt: number): void {
    const r = this.round;
    // The last instant before a bullseye stretches out.
    const left = r.flightEnd - r.flight!.t;
    this.slow = !this.still && left < 0.5 && r.goldBound() ? 0.42 : 1;
    this.trail.push(this.bobberAt());
    if (this.trail.length > 13) this.trail.shift();
    const e = r.fly(dt);
    if (e === 'skip') { const p = r.bobber(); audio.splash(0.25); this.ripples.push({ x: p.x, z: p.z, u: 0, size: 1.6 }); this.spray(p.x, p.z, 7, 0.6); return; }
    if (e) this.land(e);
  }

  private land(r: CastResult): void {
    this.landed = r;
    this.slow = 1;
    this.rest = { x: r.x, z: r.z, ring: r.zone === 'miss' ? -1 : r.ring, at: this.round.rings[r.ring].at(this.round.clock) };
    this.marker = { x: r.x, z: r.z };
    this.trail = [];
    this.setPhase('landed');
    const gold = r.zone === 'gold', hit = r.zone !== 'miss', p = project(r.x, r.z);
    audio.splash(gold ? 0.9 : 0.55);
    this.spray(r.x, r.z, gold ? 46 : hit ? 24 : 18, gold ? 1.5 : 1);
    for (let i = 0; i < 3; i++) this.ripples.push({ x: r.x, z: r.z, u: -i * 0.16, size: gold ? 5 : 3.2 });
    this.ui.pop(p.x, p.y - 12, r, this.round.best[r.ring]?.points ?? 0);
    this.ui.board(this.round, r);
    this.showStandings();
    if (this.round.ringDone) this.rivals?.finishRing();
    if (this.derby) { this.port.judge(r.zone); if (hit) { const joy = gold ? 1 : r.zone === 'inner' ? 0.62 : 0.34; this.port.cheer(joy); audio.cheer(joy); } }
    if (gold) {
      audio.perfect();
      rumble('perfect');
      this.freeze = this.still ? 0 : 0.09;
      if (!this.still) this.cameras.main.shake(170, 0.0024);
      for (let i = 0; i < 34; i++) { const a = Math.random() * 6.28, v = 30 + Math.random() * 80; this.bits.push({ x: p.x, y: p.y - 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 40, g: 90, life: 1.1, max: 1.1, c: i % 3 ? 0xffd23e : 0xfff6c0, s: i % 3 ? 1 : 2 }); }
    } else if (r.zone === 'inner') audio.chime(); else if (hit) audio.coin();
    if (hit) this.flash[r.ring] = gold ? 0.7 : 0.45;
    this.ui.message(this.explain(r), gold ? 'good' : hit ? 'hint' : 'warn');
  }

  /** One line that teaches: how far off, and what the wind did. */
  private explain(r: CastResult): string {
    const off = Math.round(Math.abs(r.long)), side = Math.round(Math.abs(r.wide)), push = Math.round(Math.abs(r.drift));
    const wind = push >= 2 ? `the wind ${r.drift > 0 ? 'added' : 'took'} ${push} m` : '';
    if (r.zone === 'gold') return wind ? `Dead center, ${wind}` : 'Dead center';
    const where = side > off ? `${side} m wide` : off < 1 ? 'Nearly center' : `${off} m too ${r.long > 0 ? 'long' : 'short'}`;
    if (side > off && side > 1) return r.skipped ? where : `${where}. Lower casts drift less`;
    if (r.skipped) return `${where}, after a skip`;
    return wind ? `${where}, ${wind}` : where;
  }

  private nextCast(): void {
    this.rest = null;
    const next = this.round.next();
    if (next === 'over') { this.showSummary(); return; }
    if (next === 'ring') {
      this.marker = null;
      this.rivals?.startRing(this.round.aim);
      this.ui.board(this.round);
      this.showWind(true);
      this.toReady(`${RINGS[this.round.aim].name}. The wind has changed`);
      return;
    }
    if (this.round.mode === 'practice' && this.landed.zone !== 'miss') { // a hit sets a new puzzle; a miss lets you try again
      this.round.shuffle(this.landed.ring);
      this.round.freshWind();
      this.showWind(true);
    }
    this.toReady();
  }

  // ------------------------------------------------------------------ results, money and exits

  private showSummary(): void {
    if (this.phase === 'summary') return;
    this.round.settle();
    this.setPhase('summary');
    this.slow = 1; this.freeze = 0; this.holder = null; this.rest = null; this.trail = [];
    const { medal, cash } = medalFor(this.round.score);
    this.crew.show(false);
    this.set3d.sync();
    this.ui.showCard({ purse: this.derby, medal, cash: this.derby ? cash : 0, round: this.round, standings: this.rivals!.standings(this.round.score, true), best: state.derbyBestScore, nextDay: this.nextDerby, still: this.still });
    if (!this.derby) { audio.chime(); return; }
    const joy = { none: 0.15, bronze: 0.4, silver: 0.7, gold: 1 }[medal];
    this.port.cheer(joy);
    audio.cheer(joy);
    if (medal !== 'none') audio.perfect();
  }

  private runSummary(dt: number): void {
    this.ui.animate(this.u, dt);
    if (this.derby && !this.still && this.u < 6) { // confetti over the harbor, more for better medals
      const rate = { none: 0, bronze: 7, silver: 18, gold: 42 }[medalFor(this.round.score).medal];
      if (Math.random() < rate * dt) this.bits.push({ x: Math.random() * 480, y: -4, vx: Math.cos(this.round.wind.angle) * 20, vy: 26 + Math.random() * 30, g: 6, life: 7, max: 7, c: [0xe2503c, 0xffd23e, 0x2f8fb0, 0xf8f2e2, 0x3f9c70][Math.floor(Math.random() * 5)], s: 2 });
    }
    const c = this.count;
    if (!c) return;
    c.u += dt / 0.8;
    c.set(Math.round(mix(c.from, c.to, 1 - (1 - Math.min(1, c.u)) ** 3)));
    if (c.u > 2) { this.count = null; this.exit(); }
  }

  /** Save the score and pay the purse, once a round, however it ends. Practice saves nothing. Returns the cash. */
  private settle(): number {
    this.round.settle(); // a bobber still in the air counts
    return settleDerby(this.round, this.derby);
  }

  /** The card's button: collect, then (by itself, or on a second press) back to the harbor. */
  private main(): void {
    if (this.leaving || this.phase !== 'summary') return;
    const from = state.money;
    if (!this.settle()) { this.exit(); return; }
    audio.coin();
    const set = this.ui.paid();
    set(from);
    this.count = { from, to: state.money, u: 0, set };
  }

  private again(): void {
    if (this.leaving || this.derby || this.phase !== 'summary') return;
    audio.click();
    this.settle();
    this.begin('best3');
  }

  /** Escape or the corner button: finish a scored round early, or go back to the modes, or leave from a card. */
  private stop(): void {
    if (this.leaving) return;
    if (this.phase === 'menu' || this.phase === 'summary') { this.exit(); return; }
    audio.click();
    if (this.round.mode === 'best3' && this.begun) this.showSummary(); else this.menu();
  }

  private askLeave(): void {
    this.cancel();
    audio.click();
    this.leaveCard.ask(this.round.mode === 'practice' ? { title: 'Leave practice?', text: 'Nothing here is scored, so you can come back any time.', stay: 'Keep casting', leave: 'Change mode' }
      : this.begun ? { title: 'Finish the round?', text: 'Your best casts so far are scored, and the round ends.', stay: 'Keep casting', leave: 'Finish' }
        : { title: 'Change mode?', text: 'You have not cast yet, so nothing is lost.', stay: 'Keep casting', leave: 'Change mode' }, () => this.stop());
  }

  private exit(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.settle();
    audio.click();
    this.cameras.main.resetFX(); // a fade-out is ignored while the opening fade-in still runs
    goTo(this, 'UpgradeShop', { pier: true });
  }

  // ------------------------------------------------------------------ drawing

  private paintBay(dt: number): void {
    const g = this.bay.clear(), r = this.round, clock = r.clock, t = this.still ? 1 : this.t;
    const picking = this.phase === 'ready' || this.phase === 'power' || this.phase === 'arc' || this.phase === 'whip';
    const blow = Math.sign(screenDir(r.wind.angle).x) * r.wind.knots / 14;
    this.aimG.clear(); this.markG.clear();
    if (picking) drawAimLine(this.aimG, r.rings[r.aim].at(clock), t);
    const only = r.mode === 'best3' && this.phase !== 'menu' && this.phase !== 'summary';
    for (let i = r.rings.length - 1; i >= 0; i--) this.ringBoxes[i] = drawRing(g, r.rings[i].def, r.rings[i].at(clock), t, { aimed: picking && i === r.aim, flash: this.flash[i], blow, dim: only && i !== r.aim });
    if (this.marker && picking) drawMarker(this.markG, this.marker.x, this.marker.z, t, 1);
    for (const p of this.ripples) {
      p.u += dt * 0.85;
      if (p.u <= 0) continue;
      const rad = p.size * (0.25 + p.u), a = (1 - p.u) * 0.9;
      for (let i = 0; i < 44; i++) { const q = (i / 44) * Math.PI * 2, s = project(p.x + Math.cos(q) * rad, p.z + Math.sin(q) * rad); g.fillStyle(0xf4fffa, a).fillRect(Math.round(s.x), Math.round(s.y), 2, 1); }
    }
    this.ripples = this.ripples.filter((p) => p.u < 1);
  }

  private paintAngler(): void {
    const g = this.rod.clear(), base = project(0, 0, DECK), gx = Math.round(base.x), gy = Math.round(base.y), skin = SKIN_TONES[state.avatar.skin]?.color ?? SKIN_TONES[3].color;
    // Rod angle: 50 = resting over the water, past 90 = back over the shoulder, loaded.
    const arcLift = (this.arc - 0.5) * 22;
    let angle = 52, bend = -14, lean = 0, smear = 0;
    const loaded = 96 + this.fill * 52;
    if (this.phase === 'power') { angle = mix(60, loaded, clamp01(this.u / 0.16)); bend = 10 + this.fill * 34; lean = -Math.round(this.fill * 2); if (this.fill > 0.9 && !this.still) angle += Math.sin(this.t * 60) * 0.8; }
    else if (this.phase === 'arc') { angle = loaded + arcLift; bend = 10 + this.fill * 30; lean = -Math.round(this.fill * 2); }
    else if (this.phase === 'whip') { const k = clamp01(this.u / WHIP) ** 1.7; angle = mix(loaded + arcLift, arcAt(this.arc) * 0.75, k); bend = mix(10 + this.fill * 30, 74 * (0.5 + this.fill * 0.5), Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.62)); lean = Math.round(k * 3); smear = Math.sin(k * Math.PI); }
    else if (this.phase === 'flight') { const k = Math.min(1, this.u / 0.5), wob = Math.exp(-this.u * 5) * Math.cos(this.u * 26); angle = mix(arcAt(this.arc) * 0.75, 40, ease(k)); bend = -10 + wob * 42; lean = Math.round(3 * (1 - k * 0.6)); }
    else if (this.phase === 'landed') { angle = 40; bend = -12; lean = 1; }
    else if (this.phase === 'reel') { angle = 58; bend = -34 + Math.sin(this.t * 30) * 3; lean = -1; }
    else if (this.phase === 'summary' || this.phase === 'menu') { angle = 78; bend = -6; }
    if (this.phase === 'ready' && !this.still) angle += Math.sin(this.t * 1.6) * 1.6;
    this.me.setPosition(gx + lean, gy);
    const hx = gx + lean + Math.round(mix(9, -3, clamp01((angle - 50) / 95))), hy = gy - Math.round(mix(14, 25, clamp01((angle - 40) / 70)));
    g.fillStyle(0x7c6c60, 0.55).fillRect(gx - 9, gy - 1, 19, 2);
    if (smear > 0.2) for (const back of [26, 14]) drawSmear(g, hx, hy, angle + back, bend, 38, smear * (back > 20 ? 0.5 : 1));
    this.tip = drawRod(g, hx, hy, angle, bend, 38, ROD_COLORS[Math.max(1, Math.min(ROD_COLORS.length, state.rodLevel)) - 1]);
    drawArm(g, gx + lean + 4, gy - 16, hx, hy, skin);
  }

  /** Where the landed bobber floats now. */
  private restAt(): Pt {
    const r = this.rest!, c = r.ring < 0 ? r.at : this.round.rings[r.ring].at(this.round.clock);
    return project(r.x + c.x - r.at.x, r.z + c.z - r.at.z);
  }

  private paintAir(dt: number): void {
    const g = this.air.clear(), r = this.round, tip = this.tip, windX = Math.sign(screenDir(r.wind.angle).x) * r.wind.knots;
    if (this.phase === 'flight' && r.flight) {
      const b = r.bobber(), p = this.bobberAt(), sh = project(b.x, b.z), k = clamp01(r.flight.t / r.flight.land);
      const w = Math.max(2, Math.round(sh.s * 0.55)); // its shadow on the water tells you where it really is
      g.fillStyle(0x07304e, 0.55).fillRect(Math.round(sh.x) - w, Math.round(sh.y), w * 2 + 1, 1).fillRect(Math.round(sh.x) - w + 1, Math.round(sh.y) + 1, w * 2 - 1, 1);
      drawLine(g, tip, p, (1 - k * 0.55) * Math.hypot(p.x - tip.x, p.y - tip.y) * 0.13, windX * k * 0.9);
      this.trail.forEach((q, i) => { const a = i / this.trail.length; g.fillStyle(0xfff4c8, a * 0.6).fillRect(Math.round(q.x), Math.round(q.y), a > 0.6 ? 2 : 1, a > 0.6 ? 2 : 1); });
      drawBobber(g, p.x, p.y, Math.max(2.3, Math.min(4.2, p.s * 0.42)), r.flight.t * 11);
    } else if (this.phase === 'landed' && this.rest) {
      const p = this.restAt(), y = p.y - 1 + Math.sin(this.u * 7) * 1.4 * Math.exp(-this.u * 1.5);
      drawLine(g, tip, { x: p.x, y: y - 2 }, -Math.min(24, 8 + this.u * 26), windX * 0.7, 0.8);
      drawBobber(g, p.x, y, 3);
    } else if (this.phase === 'reel' && this.rest) {
      const k = ease(this.u / REEL), a = this.restAt(), foot = project(3, 0), x = mix(a.x, mix(foot.x, tip.x, k), k), y = mix(a.y, k > 0.8 ? mix(foot.y, tip.y + 12, (k - 0.8) / 0.2) : foot.y, k);
      drawLine(g, tip, { x, y }, 0, 0, 0.9);
      if (k < 0.85) for (let i = 1; i < 5; i++) g.fillStyle(0xf4fffa, 0.8 - i * 0.15).fillRect(Math.round(x + i * 4), Math.round(y - i * 0.8), 4, 1).fillRect(Math.round(x + i * 4), Math.round(y + i), 3, 1);
      drawBobber(g, x, y, 3);
    } else { // dangling from the tip
      const sway = this.still ? 0 : windX * 0.32 + Math.sin(this.t * 3) * 1.2, len = this.phase === 'power' || this.phase === 'arc' ? 9 : 14, whip = this.phase === 'whip' ? -7 : 0;
      drawLine(g, tip, { x: tip.x + sway + whip, y: tip.y + len }, 0, 0, 0.9);
      drawBobber(g, tip.x + sway + whip, tip.y + len + 2, 2.6);
    }
    for (const b of this.bits) {
      b.life -= dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.life > 0) g.fillStyle(b.c, Math.min(1, (b.life / b.max) * 2.4)).fillRect(Math.round(b.x), Math.round(b.y), b.s, b.s);
    }
    this.bits = this.bits.filter((b) => b.life > 0 && b.y < 280);
  }

  /** Water thrown up at a spot, leaning with the wind. */
  private spray(x: number, z: number, n: number, power: number): void {
    const p = project(x, z), lean = Math.sign(screenDir(this.round.wind.angle).x) * this.round.wind.knots * 1.6;
    for (let i = 0; i < n; i++) this.bits.push({ x: p.x + (Math.random() - 0.5) * 8, y: p.y, vx: (Math.random() - 0.5) * 60 * power + lean, vy: (-30 - Math.random() * 75) * power, g: 240, life: 0.75, max: 0.75, c: i % 3 ? 0xeafff8 : 0x9fe4e4, s: i % 3 === 0 ? 2 : 1 });
  }
}
