// Build & Sell Surfboards (v0.6 Pass 2): a once-a-day side game. A Jungmun surfer orders a board; pick
// the blank and fins and sand the outline, brush on the base coat and a taped decal, then buff it with
// steady circles. The board itself (what is rough, painted, shiny) lives in ui/surf/workBoard.ts;
// tuning, orders, grading and pay in config/surfboardData.ts; money and save rules in PierActivities.
import Phaser from 'phaser';
import {
  PAINT, PAY, POLISH, STAGE, gradeBoard, rollBoardOrder, shapeName,
  type BoardOrder, type BoardResult, type DecalId, type FinId, type ShapeId,
} from '../config/surfboardData';
import { RENDER_ZOOM } from '../config/gameConfig';
import { state, type SurfboardDesign } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { beginDaily, payDaily, playedToday } from '../systems/PierActivities';
import { SurfboardOverlay } from '../ui/dom/surfboardOverlay';
import { BOARD, ShapingBay, WIN, drawTool, type Tool } from '../ui/surf/bayArt';
import { SUN_R, SUN_U, colorOf, halfWidth } from '../ui/surf/boardArt';
import { SurferBust } from '../ui/surf/surferArt';
import { WorkBoard } from '../ui/surf/workBoard';
import { goTo, onKey, onKeyUp } from '../ui/widgets';

type Phase = 'sand' | 'base' | 'decal' | 'polish' | 'finish' | 'summary';
interface Pt { x: number; y: number; }
interface Bit { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; c: number; s: number; }

const LEFT = ['KeyA', 'ArrowLeft'], RIGHT = ['KeyD', 'ArrowRight'];
const ARROWS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
const WASD: Record<string, string> = { KeyW: 'ArrowUp', KeyD: 'ArrowRight', KeyS: 'ArrowDown', KeyA: 'ArrowLeft' };
const ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

export class SurfboardShopScene extends Phaser.Scene {
  private ui!: SurfboardOverlay;
  private bay!: ShapingBay;
  private surfer!: SurferBust;
  private board!: WorkBoard;
  private toolG!: Phaser.GameObjects.Graphics;
  private fxG!: Phaser.GameObjects.Graphics;
  private order!: BoardOrder;
  private made: Partial<SurfboardDesign> = {};
  private phase: Phase = 'sand';
  private t = 0;
  private u = 0;
  private wait = 0; // a beat between stages
  private after: (() => void) | null = null;
  private begun = false;
  private paid = false;
  private leaving = false;
  private asking = false;
  private stagesDone: 0 | 1 | 2 = 0;
  private result: BoardResult | null = null;
  private ready = false; // false while we only bounce back to the Harbor
  private still = false;
  private coats = [0, 0];
  // Tool
  private down = false;
  private hover = false;
  private at: Pt = { x: BOARD.x, y: BOARD.y };
  private queue: { x: number; y: number; ms: number; lift?: boolean }[] = [];
  private prev: { x: number; y: number; ms: number } | null = null;
  private carry = 0;
  private speed = 0;
  private workT = 0; // seconds since the tool last did something
  private progress = 0;
  // Circle reading for the polish
  private turns: { t: number; d: number }[] = [];
  private heading: number | null = null;
  private circ = 0;
  private anchor: Pt | null = null;
  // Keyboard hands
  private kb = { active: false, path: [] as Pt[], pos: 0, left: 0, lastSide: 0, angle: -Math.PI / 2, target: -Math.PI / 2, dir: 1, lastArrow: -1, cx: 0, way: 1, hold: false };
  private bits: Bit[] = [];
  private said = new Set<string>();

  constructor() { super('SurfboardShop'); }

  create(): void {
    this.input.enabled = true;
    this.ready = false;
    this.made = {}; this.phase = 'sand'; this.t = 0; this.u = 0; this.wait = 0; this.after = null;
    this.begun = this.paid = this.leaving = this.asking = false;
    this.stagesDone = 0; this.result = null; this.coats = [0, 0];
    this.down = this.hover = false; this.queue = []; this.prev = null; this.carry = 0; this.speed = 0; this.workT = 9; this.progress = 0;
    this.at = { x: BOARD.x, y: BOARD.y };
    this.turns = []; this.heading = null; this.circ = 0; this.anchor = null;
    this.kb = { active: false, path: [], pos: 0, left: 0, lastSide: 0, angle: -Math.PI / 2, target: -Math.PI / 2, dir: 1, lastArrow: -1, cx: 0, way: 1, hold: false };
    this.bits = []; this.said.clear();
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (playedToday('surfboardDay')) { this.leaving = true; goTo(this, 'UpgradeShop', { pier: true }); return; }

    this.cameras.main.fadeIn(300, 236, 244, 232);
    audio.setAmbient('day');
    this.order = rollBoardOrder(state.day);
    this.bay = new ShapingBay(this, this.still);
    this.surfer = new SurferBust(this, this.order.surfer.id, 200, WIN.y + WIN.h, this.still);
    this.board = new WorkBoard(this, BOARD.x, BOARD.y);
    this.board.image.setDepth(10);
    this.toolG = this.add.graphics().setDepth(14);
    this.fxG = this.add.graphics().setDepth(24);

    this.ui = new SurfboardOverlay(this, this.order, {
      onShape: (s) => this.pickShape(s), onFins: (f) => this.pickFins(f), onBase: (c) => this.pickBase(c),
      onDecal: (d) => this.pickDecal({ decal: d }), onStripe: (c) => this.pickDecal({ stripeColor: c }),
      onNext: () => this.next(), onLeave: () => this.stop(), onKeep: () => this.keepBuilding(), onStop: () => this.stopNow(), onPay: () => this.exit(),
    });
    this.ui.showRack('parts');
    this.ui.job(0, 'Shape and sand', 'Smoothness', 'Drag along the edge of the board. Or tap A and D in turn.');
    this.ui.next('Next: paint', false);
    this.ui.say(this.order.line, 'talk');
    this.bindInput();
    this.ready = true;
  }

  // ------------------------------------------------------------------ input

  private bindInput(): void {
    const canvas = this.game.canvas;
    const pos = (e: PointerEvent): Pt => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * (canvas.width / RENDER_ZOOM), y: ((e.clientY - r.top) / r.height) * (canvas.height / RENDER_ZOOM) };
    };
    const release = () => { this.lift(); this.kb.hold = false; };
    const downOn = (e: PointerEvent) => {
      if (!this.sys.isActive() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const p = pos(e);
      this.at = p; this.down = true; this.hover = true; this.kb.active = false;
      this.queue.push({ ...p, ms: e.timeStamp, lift: true });
      this.hintIfIdle();
    };
    const move = (e: PointerEvent) => {
      const p = pos(e);
      this.hover = e.target === canvas || this.down;
      if (!this.down) { if (e.movementX || e.movementY) { if (this.hover) this.kb.active = false; if (!this.kb.active) this.at = p; } return; }
      this.queue.push({ ...p, ms: e.timeStamp });
      if (this.queue.length > 200) this.queue.shift();
    };
    canvas.addEventListener('pointerdown', downOn);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    const pageHide = (e: PageTransitionEvent) => { if (!e.persisted) this.settle(); };
    window.addEventListener('pagehide', pageHide);
    onKey(this, (e) => this.keyDown(e));
    onKeyUp(this, (e) => { if (e.code === 'Space') { this.kb.hold = false; e.preventDefault(); } });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      release();
      canvas.removeEventListener('pointerdown', downOn);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
      window.removeEventListener('pagehide', pageHide);
      canvas.style.cursor = '';
      audio.stopLoops();
      this.settle(); // whatever way we left, the board is paid for
    });
  }

  private lift(): void {
    if (!this.down) return;
    this.down = false;
    this.turns = []; this.heading = null; this.anchor = null;
  }

  private keyDown(e: KeyboardEvent): void {
    if (e.code === 'Escape') { if (this.asking) this.keepBuilding(); else this.stop(); return; }
    if (this.asking || this.phase === 'summary') { if (e.code === 'Space' && this.u > 0.3) this.ui.pressFocused(); return; }
    if (this.leaving || this.phase === 'finish') return;
    if (e.code === 'Space') { if (this.ui.buttonFocused) this.ui.pressFocused(); else if (this.phase === 'polish') { this.kb.hold = true; this.kb.active = true; } return; }
    if (e.code === 'Enter') { if (!this.ui.buttonFocused) this.next(); return; }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (digit) { this.ui.pressOption(Number(digit[1])); return; }
    const arrow = ARROWS.indexOf(WASD[e.code] ?? e.code);
    if (arrow < 0) return;
    e.preventDefault();
    if (this.down || this.wait > 0) return;
    this.hintIfIdle();
    if (this.phase === 'polish') this.keyCircle(arrow);
    else if (LEFT.includes(e.code) || RIGHT.includes(e.code)) this.keyStroke(LEFT.includes(e.code) ? -1 : 1);
  }

  /** Alternate left and right: each tap is one stroke along the edge (or the next row of paint). */
  private keyStroke(side: number): void {
    const k = this.kb;
    if (!this.canWork()) return;
    if (!k.active || !k.path.length) { k.active = true; if (!k.path.length) { k.path = this.keyPath(); k.pos = 0; k.left = 0; } }
    k.left += side === k.lastSide ? 14 : this.phase === 'sand' ? 62 : 74; // the same way twice barely scuffs
    k.lastSide = side;
  }

  /** Arrow keys in a ring: every next key is a quarter circle. */
  private keyCircle(arrow: number): void {
    const k = this.kb;
    k.active = true;
    const from = k.lastArrow;
    k.lastArrow = arrow;
    if (from < 0) { k.target += Math.PI / 2; return; }
    const step = (arrow - from + 4) % 4;
    if (step === 0 || step === 2) return;
    k.dir = step === 1 ? 1 : -1;
    k.target = Math.min(k.angle + Math.PI, k.target + Math.PI / 2);
  }

  private keyPath(): Pt[] {
    const b = this.board, L = b.length, H = b.halfW, shape = b.shape!;
    if (this.phase === 'sand') return b.path;
    const out: Pt[] = [];
    const to = (p: Pt) => {
      const q = out[out.length - 1];
      if (!q) { out.push(p); return; }
      const d = Math.max(1, Math.ceil(Math.hypot(p.x - q.x, p.y - q.y)));
      for (let i = 1; i <= d; i++) out.push({ x: q.x + ((p.x - q.x) * i) / d, y: q.y + ((p.y - q.y) * i) / d });
    };
    if (this.phase === 'base') {
      [-0.62, 0, 0.62].forEach((r, i) => {
        const y = r * H, xs: number[] = [];
        for (let u = 0; u <= 1; u += 0.01) if (halfWidth(shape, u) * H >= Math.abs(y) - 3) xs.push((u - 0.5) * L);
        const a = xs[0] - 2, z = xs[xs.length - 1] + 2;
        to({ x: i % 2 ? z : a, y }); to({ x: i % 2 ? a : z, y });
      });
    } else if (this.made.decal === 'stripe') {
      to({ x: -L / 2, y: -2 }); to({ x: L / 2, y: -2 }); to({ x: L / 2, y: 2 }); to({ x: -L / 2, y: 2 });
    } else {
      let flip = 1;
      for (let d = -0.6; d < 0.62; d += 0.2) {
        const x = (SUN_U - 0.5) * L + d * H, reach = Math.max(3, Math.sqrt(SUN_R ** 2 - d * d) * H - 4);
        to({ x, y: -reach * flip }); to({ x, y: reach * flip }); flip = -flip;
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ choices

  private pickShape(s: ShapeId): void {
    if (this.phase !== 'sand' || this.wait > 0 || this.made.shape === s) return;
    this.made.shape = s;
    this.board.setShape(s);
    this.kb.path = []; this.progress = 0;
    audio.clank();
    this.burst(16, 0xf4ead2);
    this.bay.dust = 0.6;
    this.ui.say(`One ${shapeName(s).toLowerCase()} blank. ${this.made.fins ? 'Sand the edge smooth.' : 'Which fins?'}`);
  }

  private pickFins(f: FinId): void {
    if (this.phase !== 'sand' || this.wait > 0) return;
    this.made.fins = f;
    this.board.setFins(f);
    audio.click();
    this.ui.say(this.made.shape ? 'Follow the edge all the way round. Long, calm strokes.' : 'Now pick a foam blank.');
  }

  private pickBase(c: string): void {
    if (this.phase !== 'base' || this.wait > 0 || this.made.baseColor === c) return;
    const fresh = !this.made.baseColor;
    this.made.baseColor = c;
    this.board.setBase(colorOf(c, 0xf28a2e));
    this.kb.path = []; this.progress = 0;
    audio.click();
    this.ui.say(fresh ? 'Brush it on. Rush it and the coat goes streaky.' : 'Fresh tin, fresh coat.');
  }

  private pickDecal(d: { decal?: DecalId; stripeColor?: string }): void {
    if (this.phase !== 'decal' || this.wait > 0) return;
    if ((d.decal && d.decal === this.made.decal) || (d.stripeColor && d.stripeColor === this.made.stripeColor)) return;
    Object.assign(this.made, d);
    audio.click();
    this.kb.path = []; this.progress = 0;
    if (this.made.decal && this.made.stripeColor) {
      this.board.setDecal(this.made.decal as DecalId, colorOf(this.made.stripeColor, 0xffffff));
      this.ui.say('Taped off. Fill the gap and stay on the tape.');
    } else this.ui.say(this.made.decal ? 'And the color?' : 'Stripe or sunset?');
  }

  /** Is the current stage ready to be worked on? */
  private canWork(): boolean {
    if (this.wait > 0 || this.asking || this.leaving) return false;
    if (this.phase === 'sand') return !!this.made.shape;
    if (this.phase === 'base') return !!this.made.baseColor;
    if (this.phase === 'decal') return !!this.made.decal && !!this.made.stripeColor;
    return this.phase === 'polish';
  }

  private hintIfIdle(): void {
    if (this.canWork() || this.wait > 0 || this.asking) return;
    if (this.phase === 'sand') this.ui.say('Pick a foam blank first. My order is on the card.', 'warn');
    else if (this.phase === 'base') this.ui.say('Pick a base coat first.', 'warn');
    else if (this.phase === 'decal') this.ui.say('Pick a design and a color first.', 'warn');
  }

  // ------------------------------------------------------------------ stages

  private get nextLabel(): string { return this.phase === 'sand' ? 'Next: paint' : this.phase === 'base' ? 'Next: design' : this.phase === 'decal' ? 'Next: polish' : 'Finish board'; }
  private get canNext(): boolean { return this.wait <= 0 && this.progress >= STAGE.next && (this.phase !== 'sand' || !!this.made.fins); }

  private next(): void {
    if (this.asking || this.leaving || !this.canNext || this.phase === 'finish' || this.phase === 'summary') return;
    this.lift();
    this.queue = [];
    this.kb.path = []; this.kb.left = 0; this.kb.pos = 0; this.kb.active = false; this.kb.lastSide = 0;
    const full = this.progress >= STAGE.full;
    if (this.phase === 'base') this.coats[0] = this.board.coatScore();
    if (this.phase === 'decal') this.coats[1] = this.board.coatScore();
    if (full && this.phase === 'sand') this.board.finishSanding();
    if (full && (this.phase === 'base' || this.phase === 'decal')) this.board.fillCoat();
    if (full) audio.chime(); else audio.click();
    if (this.phase === 'sand') {
      this.stagesDone = 1;
      this.pause(0.5, full ? 'Smooth as a river stone.' : 'Rough, but it is my kind of rough.', full, () => {
        this.enter('base');
        this.ui.showRack('base');
        this.ui.job(1, 'Base coat', 'Paint coverage', 'Drag the brush along the board. Or tap A and D in turn.');
        this.ui.say('Now the base coat. Check my card.');
      });
    } else if (this.phase === 'base') {
      this.pause(0.4, '', full, () => {
        this.enter('decal');
        this.ui.showRack('decal');
        this.ui.job(1, 'Design', 'Design painted', 'Fill the taped shape. Or tap A and D in turn.');
        this.ui.say('Design next. Pick the shape and its color.');
      });
    } else if (this.phase === 'decal') {
      this.stagesDone = 2;
      this.peel();
      const clean = this.board.mess < 0.06;
      this.pause(0.9, clean ? 'Ooh, crisp edges.' : 'A little wild round the edges. I like it.', full && clean, () => {
        this.enter('polish');
        this.kb.cx = 9 - this.board.length / 2; this.kb.way = 1;
        this.ui.showRack('none');
        this.ui.job(2, 'Wax and polish', 'Shine', 'Rub in steady circles, tail to nose. Or tap the arrow keys in a ring, or hold Space.');
        this.ui.say('Wax on. Steady circles bring up the shine.');
      });
    } else this.finish();
  }

  private pause(sec: number, say: string, good: boolean, then: () => void): void {
    this.wait = sec; this.after = then;
    if (say) this.ui.say(say, good ? 'good' : 'talk');
    this.ui.next(this.nextLabel, false);
  }

  private enter(p: Phase): void { this.phase = p; this.progress = 0; this.u = 0; this.ui.next(this.nextLabel, false); }

  private peel(): void {
    // The tape comes off in curling strips.
    const b = this.board;
    for (let i = 0; i < 34; i++) {
      const p = b.world((Math.random() - 0.5) * b.length * (this.made.decal === 'stripe' ? 0.95 : 0.2) + (this.made.decal === 'stripe' ? 0 : b.length * 0.06), (Math.random() - 0.5) * b.halfW * 1.3);
      this.bits.push({ x: p.x, y: p.y, vx: 30 + Math.random() * 70, vy: -60 - Math.random() * 60, g: 220, life: 0.9, max: 0.9, c: i % 3 ? 0x8ec3d8 : 0xc4e2ec, s: 3 });
    }
    b.peelTape();
    audio.rub('sand', 1);
  }

  private finish(): void {
    const made = this.design()!;
    const scores = { sand: Math.max(0, this.board.sandScore()), paint: Math.round((this.coats[0] + this.coats[1]) / 2), polish: this.board.polishScore() };
    this.result = gradeBoard(scores, this.order.design, made);
    this.phase = 'finish'; this.u = 0;
    this.surfer.setMood('happy');
    this.ui.say(this.result.grade === 'Perfect' ? 'Oh. Oh wow.' : 'Is it done? It is done!', 'good');
    this.ui.next('Finish board', false);
    if (this.result.grade === 'Perfect') audio.perfect(); else audio.chime();
  }

  private design(): SurfboardDesign | null {
    const { shape, fins, baseColor, decal, stripeColor } = this.made;
    return shape && fins && baseColor && decal && stripeColor ? { shape, fins, baseColor, decal, stripeColor } : null;
  }

  // ------------------------------------------------------------------ money and exits

  private get asIs(): number { return PAY.unfinished[this.stagesDone]; }

  /** Pay for the board exactly once, however the scene ends. An unfinished one goes for a flat price. */
  private settle(): void {
    if (this.paid || !this.begun) return;
    this.paid = true;
    if (this.result) { state.lastSurfboard = this.design(); payDaily(this.result.total); } else if (this.asIs) payDaily(this.asIs);
  }

  /** Escape / the corner button. Before the first stroke today's order simply waits for you. */
  private stop(): void {
    if (this.leaving || this.phase === 'finish') return;
    if (!this.begun || this.phase === 'summary') { this.exit(); return; }
    this.lift(); this.queue = []; this.kb.hold = false;
    this.asking = true; this.u = 0;
    audio.click();
    this.ui.confirmStop(this.asIs);
  }
  private keepBuilding(): void { this.asking = false; audio.click(); this.ui.closeCard(); }
  private stopNow(): void {
    this.asking = false;
    if (!this.asIs) { this.exit(); return; }
    this.phase = 'summary'; this.u = 0;
    this.ui.showUnfinished(this.asIs);
  }

  private exit(): void {
    if (this.leaving) return;
    this.leaving = true;
    const cash = this.begun && !this.paid && (this.result || this.asIs);
    this.settle();
    if (cash) audio.coin(); else audio.click();
    audio.stopLoops();
    this.cameras.main.resetFX(); // a fade-out is ignored while the opening fade-in still runs
    goTo(this, 'UpgradeShop', { pier: true });
  }

  // ------------------------------------------------------------------ loop

  update(_t: number, dms: number): void {
    if (!this.ready) return;
    const dt = Math.min(dms / 1000, 0.05);
    this.t += dt; this.u += dt; this.workT += dt;
    if (this.wait > 0 && !this.asking && (this.wait -= dt) <= 0) { this.wait = 0; const f = this.after; this.after = null; f?.(); }
    if (this.phase === 'finish' || this.phase === 'summary') this.runFinish(dt);
    else if (!this.asking && !this.leaving) {
      this.runKeys(dt);
      this.runPointer();
      this.measure();
    }
    const sweep = this.phase === 'finish' ? this.u / 0.9 - 0.1 : -1;
    this.board.render(sweep > 1.1 ? -1 : sweep);
    this.bay.update(this.t, dt);
    this.surfer.update(this.t);
    this.paintTool();
    this.paintBits(dt);
  }

  private runPointer(): void {
    const q = this.queue; this.queue = [];
    for (const p of q) {
      if (p.lift || !this.prev) { this.prev = p; this.speed = 0; this.carry = 0; this.heading = null; this.at = p; continue; }
      const sec = Math.max(0.004, Math.min(0.1, (p.ms - this.prev.ms) / 1000));
      this.travel(this.prev, p, sec);
      this.prev = p;
    }
  }

  /** Move the tool from a to b, working the board every 3 px on the way. */
  private travel(a: Pt, b: Pt, sec: number): void {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    this.at = { x: b.x, y: b.y };
    if (d < 0.05) return;
    this.speed += (d / sec - this.speed) * 0.45;
    if (!this.canWork()) return;
    let s = 3 - this.carry;
    for (; s <= d; s += 3) this.touch(a.x + ((b.x - a.x) * s) / d, a.y + ((b.y - a.y) * s) / d, 3, Math.atan2(b.y - a.y, b.x - a.x));
    this.carry = d - (s - 3);
  }

  private touch(x: number, y: number, step: number, dir: number): void {
    const p = this.board.local(x, y);
    let hit = 0;
    if (this.phase === 'sand') {
      const r = this.board.sand(p.x, p.y, step, this.speed);
      hit = r.bite;
      if (hit > 0) {
        this.start();
        this.bay.dust = Math.min(1, this.bay.dust + 0.012);
        if (Math.random() < 0.55 * hit + 0.1) this.spray(x, y, dir, Math.random() < 0.7 ? 0xfff8e6 : 0xe0d2b4, 1);
      }
      if (r.ding) {
        audio.clank();
        this.ui.say('Easy! You wore a dent there. Keep moving.', 'warn');
        for (let i = 0; i < 9; i++) this.spray(x, y, dir + (Math.random() - 0.5) * 3, 0xe8d8b8, 2);
      } else if (this.speed > 620 && hit > 0) this.once('wild', 'Slower bites deeper. You are only tickling it.', 'warn');
    } else if (this.phase === 'base' || this.phase === 'decal') {
      hit = this.board.brush(p.x, p.y, step, this.speed);
      const c = colorOf((this.phase === 'base' ? this.made.baseColor : this.made.stripeColor) ?? '', 0xffffff);
      if (hit && Math.random() < 0.12 + this.speed / 4000) this.spray(x, y, dir, c, Math.random() < 0.3 ? 2 : 1);
      if (!this.board.onBoard(p.x, p.y, 9)) {
        if (this.phase === 'base' && Math.random() < 0.35) this.bits.push({ x, y: y + 6, vx: 0, vy: 20, g: 260, life: 0.5, max: 0.5, c, s: 2 });
        if (this.board.spill > PAINT.spillGrace) this.once('spill', 'That is my floor you are painting.', 'warn');
      }
      if (this.phase === 'base' && this.speed > 700) this.once('streak', 'Slow down, it is going on streaky.', 'warn');
      if (this.phase === 'decal' && this.board.taped && !this.said.has('mess') && this.board.mess > 0.08) this.once('mess', 'You are past the tape. Small strokes.', 'warn');
    } else if (this.phase === 'polish') {
      this.readTurn(x, y);
      hit = this.board.polish(p.x, p.y, step, this.kb.hold ? Math.min(0.55, this.circ) : this.circ);
      if (hit && Math.random() < 0.1 + this.circ * 0.22) this.sparkle(x + (Math.random() - 0.5) * 22, y + (Math.random() - 0.5) * 16);
      if (this.board.shine > 0.18 && this.board.steadiness < 0.35) this.once('lines', 'Round and round, not back and forth.', 'warn');
    }
    if (hit > 0) { this.workT = 0; audio.rub(this.phase === 'sand' ? 'sand' : this.phase === 'polish' ? 'polish' : 'brush', Math.min(1, 0.25 + this.speed / 700)); }
  }

  /** How circular the last half second of rubbing was, 0-1: it keeps turning, and keeps turning one way. */
  private readTurn(x: number, y: number): void {
    // Headings are read over 6 px steps, so a shaky hand still counts as a circle.
    const a = this.anchor;
    if (!a || this.heading === null && !this.turns.length && Math.hypot(x - a.x, y - a.y) > 40) { this.anchor = { x, y }; return; }
    if (Math.hypot(x - a.x, y - a.y) < 6) return;
    const dir = Math.atan2(y - a.y, x - a.x);
    this.anchor = { x, y };
    if (this.heading !== null) {
      const d = Math.atan2(Math.sin(dir - this.heading), Math.cos(dir - this.heading));
      this.turns.push({ t: this.t, d });
    }
    this.heading = dir;
    while (this.turns.length && this.turns[0].t < this.t - 0.5) this.turns.shift();
    let sum = 0, all = 0;
    for (const n of this.turns) { sum += n.d; all += Math.abs(n.d); }
    const span = Math.max(0.2, Math.min(0.5, this.turns.length ? this.t - this.turns[0].t : 0));
    const q = all > 0.4 ? (Math.abs(sum) / all) ** 2 * Math.min(1, Math.abs(sum) / span / POLISH.turn) : 0;
    this.circ += (q - this.circ) * 0.22;
  }

  private runKeys(dt: number): void {
    const k = this.kb, b = this.board;
    if (!k.active || this.down || !this.canWork()) return;
    if (this.phase === 'polish') {
      if (k.hold) k.target = k.angle + 5.2 * dt + 0.001;
      const turn = Math.min(k.target - k.angle, (k.hold ? 5.2 : 8.5 + Math.max(0, k.target - k.angle - 1.6) * 6) * dt);
      if (turn <= 0) return;
      const R = Math.max(11, b.halfW * 0.54), pt = () => b.world(k.cx + Math.cos(k.angle * k.dir) * R, Math.sin(k.angle * k.dir) * R);
      const lim = b.length / 2 - 9;
      const from = pt();
      k.angle += turn;
      k.cx += k.way * turn * 5.2;
      if (Math.abs(k.cx) > lim) { k.cx = Math.sign(k.cx) * lim; k.way = -k.way; }
      this.travel(from, pt(), dt);
      return;
    }
    if (k.left <= 0 || !k.path.length) return;
    const speed = 250 + Math.max(0, k.left - 62) * 9; // mashing turns into a wild scribble
    let d = Math.min(k.left, speed * dt);
    k.left -= d;
    const n = k.path.length;
    while (d > 0) {
      const from = b.world(k.path[Math.floor(k.pos) % n].x, k.path[Math.floor(k.pos) % n].y);
      const adv = Math.min(d, 4);
      k.pos += adv; d -= adv;
      const i = Math.floor(k.pos) % n;
      if (k.pos >= n && this.phase !== 'sand') { k.path = [...k.path].reverse(); k.pos = 0; }
      const to = b.world(k.path[i].x, k.path[i].y);
      this.travel(from, to, Math.max(0.004, adv / speed));
    }
  }

  private measure(): void {
    const b = this.board;
    if (this.wait <= 0 && this.workT < 0.2) {
      const v = this.phase === 'sand' ? b.smooth : this.phase === 'polish' ? b.shine : b.covered;
      this.progress = v;
    } else if (this.wait <= 0 && !this.canWork()) this.progress = 0;
    this.ui.meter(Math.min(1, this.progress / STAGE.full));
    this.ui.next(this.nextLabel, this.canNext);
    if (this.wait > 0 || this.progress < STAGE.full) return;
    if (this.phase === 'sand' && !this.made.fins) { this.once('fins', 'Smooth! Now pick the fins.', 'good'); return; }
    this.next();
  }

  private start(): void {
    if (this.begun) return;
    this.begun = true;
    beginDaily('surfboardDay');
    this.ui.setStarted();
  }
  private once(id: string, text: string, tone: 'warn' | 'good'): void { if (!this.said.has(id)) { this.said.add(id); this.ui.say(text, tone); } }

  // ------------------------------------------------------------------ finale

  private runFinish(dt: number): void {
    if (!this.result) return;
    const b = this.board.image;
    if (Math.random() < dt * (this.result.grade === 'Perfect' ? 16 : 8)) { const p = this.board.glint(); if (p) { const w = this.board.world(p.x, p.y); this.sparkle(w.x, w.y, true); } }
    if (this.phase === 'finish') {
      const k = ease((this.u - 0.9) / 0.6);
      b.y = Math.round((BOARD.y - 44) + (46 - BOARD.y) * k);
      if (k > 0) b.setDepth(20);
      if (this.u > 1.55) { this.phase = 'summary'; this.u = 0; this.ui.showResult(this.result, this.design()!); }
    } else b.y = Math.round(2 + (this.still ? 0 : Math.sin(this.u * 1.5) * 1.5));
  }

  // ------------------------------------------------------------------ drawing

  private get tool(): Tool { return this.phase === 'sand' ? 'sand' : this.phase === 'base' ? 'brush' : this.phase === 'decal' ? 'detail' : 'polish'; }

  private paintTool(): void {
    const g = this.toolG.clear();
    const live = this.canWork() && (this.kb.active || (this.hover && (this.down || this.at.y > 112)));
    this.game.canvas.style.cursor = live && !this.kb.active ? 'none' : '';
    if (!live) return;
    const c = colorOf((this.phase === 'decal' ? this.made.stripeColor : this.made.baseColor) ?? '', 0xffffff);
    if (this.kb.active && this.kb.path.length && this.workT > 5) { const p = this.kb.path[Math.floor(this.kb.pos) % this.kb.path.length]; this.at = this.board.world(p.x, p.y); }
    const pressed = this.down || (this.kb.active && this.workT < 0.15);
    const jig = pressed && this.phase === 'sand' && !this.still ? Math.round(Math.sin(this.t * 60) * 0.6) : 0;
    drawTool(g, this.tool, this.at.x, this.at.y + jig, c, pressed, Math.sin(this.t * 14) * (pressed ? 1.5 : 0));
  }

  private push(b: Bit): void { if (this.bits.length < 170) this.bits.push(b); }
  private spray(x: number, y: number, dir: number, c: number, s: number): void {
    const a = dir + Math.PI + (Math.random() - 0.5) * 1.6, v = 20 + Math.random() * 60, life = 0.35 + Math.random() * 0.5;
    this.push({ x, y: y + 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 18, g: 120, life, max: life, c, s });
  }
  private sparkle(x: number, y: number, big = false): void { const life = big ? 0.6 : 0.4; this.push({ x, y, vx: 0, vy: -4, g: 0, life, max: life, c: 0xffffff, s: big ? 9 : 8 }); }
  private burst(n: number, c: number): void {
    for (let i = 0; i < n; i++) { const p = this.board.world((Math.random() - 0.5) * this.board.length, 24); this.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 60, vy: -10 - Math.random() * 40, g: 150, life: 0.7, max: 0.7, c, s: 1 }); }
  }

  private paintBits(dt: number): void {
    const g = this.fxG.clear();
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bits) {
      b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      const x = Math.round(b.x), y = Math.round(b.y), f = b.life / b.max;
      if (b.s >= 8) { // four-point glint: opens, then closes
        const r = Math.round(Math.sin(f * Math.PI) * (b.s === 9 ? 4 : 2.4));
        g.fillStyle(0xffffff, 1).fillRect(x - r, y, r * 2 + 1, 1).fillRect(x, y - r, 1, r * 2 + 1);
        if (r > 1) g.fillStyle(0xfff2b8, 0.8).fillRect(x - 1, y - 1, 3, 3);
      } else if (b.s === 3) g.fillStyle(b.c, Math.min(1, f * 2)).fillRect(x, y, 7, 2).fillRect(x + 6, y - 2, 2, 3);
      else g.fillStyle(b.c, Math.min(1, f * 1.8)).fillRect(x, y, b.s, b.s);
    }
  }
}
