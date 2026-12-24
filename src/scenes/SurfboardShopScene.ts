// Surfboard Shop (v0.6 Pass 2, a freeform studio since v0.8 Pass 2): once a day a Jungmun surfer comes by
// with a wish. Pick a blank and fins, paint whatever you like for as long as you like, and finish whenever
// you are happy. Nothing about the painting is graded. The board and its paint live in ui/surf/workBoard.ts;
// tools, wishes and pay in config/surfboardData.ts; money and save rules in PierActivities and SurfboardRack.
import Phaser from 'phaser';
import {
  BRUSHES, PAINTS, SPRAY, rollBoardWish, sellBoard,
  type BoardSale, type BoardWish, type BrushId, type FinId, type PatternId, type ShapeId, type StampId,
} from '../config/surfboardData';
import { RENDER_ZOOM } from '../config/gameConfig';
import { attachBackdrop, backdropModule, showArt } from '../render3d/backdrop';
import { state, type SurfboardDesign } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { beginDaily, payDaily, playedToday } from '../systems/PierActivities';
import { rackBoard, saveBoardToRack } from '../systems/SurfboardRack';
import { SurfboardOverlay } from '../ui/dom/surfboardOverlay';
import { BOARD, ShapingBay, WIN, drawTool } from '../ui/surf/bayArt';
import { STAMP_R, inStamp } from '../ui/surf/patterns';
import { SurferBust } from '../ui/surf/surferArt';
import { WorkBoard, type Ink } from '../ui/surf/workBoard';
import { goTo, onKey, onKeyUp } from '../ui/widgets';

/** build: shaping and painting. finish: the clear coat runs and the board is lifted up. card: sold, rack open. */
type Phase = 'build' | 'finish' | 'card';
interface Pt { x: number; y: number; }
interface Bit { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; c: number; s: number; }

const DIRS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};
const KEY_SPEED = 120; // world px per second for the keyboard brush
const LIFT = 114; // how far the finished board rises, clear of the card
const ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

const SHACK_3D = backdropModule<void>(() => import('../render3d/MinigameBackdrops3D').then((m) => m.SurfShackBackdrop3D));

export class SurfboardShopScene extends Phaser.Scene {
  private ui!: SurfboardOverlay;
  private bay!: ShapingBay;
  private surfer!: SurferBust;
  private board!: WorkBoard;
  private toolG!: Phaser.GameObjects.Graphics;
  private fxG!: Phaser.GameObjects.Graphics;
  private wish!: BoardWish;
  private phase: Phase = 'build';
  private t = 0;
  private u = 0; // seconds in this phase
  private ready = false; // false while we only bounce back to the Harbor
  private still = false;
  private begun = false; // today's board is spoken for
  private paid = false;
  private leaving = false;
  private asking = false;
  private made: SurfboardDesign | null = null;
  private sale: BoardSale | null = null;
  // What is in your hand
  private brush: BrushId = 'medium';
  private stamp: StampId | null = null;
  private erasing = false;
  private paint = 0; // index into PAINTS
  private opacity = 100;
  // Pointer
  private down = false;
  private hover = false;
  private at: Pt = { x: BOARD.x, y: BOARD.y };
  private queue: (Pt & { lift?: boolean })[] = [];
  private prev: Pt | null = null;
  // Keyboard hand
  private kb = { active: false, held: new Set<string>(), press: false };
  private bits: Bit[] = [];
  private said = new Set<string>();

  constructor() { super('SurfboardShop'); }

  create(): void {
    this.input.enabled = true;
    this.phase = 'build'; this.t = 0; this.u = 0;
    this.ready = this.begun = this.paid = this.leaving = this.asking = false;
    this.made = null; this.sale = null;
    this.brush = 'medium'; this.stamp = null; this.erasing = false; this.opacity = 100;
    this.down = this.hover = false; this.queue = []; this.prev = null;
    this.at = { x: BOARD.x, y: BOARD.y };
    this.kb = { active: false, held: new Set(), press: false };
    this.bits = []; this.said.clear();
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (playedToday('surfboardDay')) { this.leaving = true; goTo(this, 'UpgradeShop', { pier: true }); return; }

    this.cameras.main.fadeIn(300, 236, 244, 232);
    audio.setAmbient('day');
    this.wish = rollBoardWish(state.day);
    this.paint = PAINTS.findIndex((p) => p.hex === this.wish.color.hex);
    this.bay = new ShapingBay(this, this.still);
    attachBackdrop<void>(this, { module: SHACK_3D, state: () => undefined, on3d: (on) => showArt(this, this.bay.scenery, !on) });
    this.showRack();
    this.surfer = new SurferBust(this, this.wish.surfer.id, 200, WIN.y + WIN.h, this.still);
    this.board = new WorkBoard(this, BOARD.x, BOARD.y);
    this.board.image.setDepth(10);
    this.toolG = this.add.graphics().setDepth(14);
    this.fxG = this.add.graphics().setDepth(24);

    this.ui = new SurfboardOverlay(this, this.wish, { shape: this.board.shape, fins: this.board.fins, paint: this.paint, brush: this.brush, opacity: this.opacity }, {
      onShape: (s) => this.pickShape(s), onFins: (f) => this.pickFins(f),
      onPaint: (i) => { this.paint = i; this.erasing = false; this.pickedTool(); },
      onBrush: (b) => { this.brush = b; this.stamp = null; this.pickedTool(); },
      onEraser: () => { this.erasing = !this.erasing; this.stamp = null; this.pickedTool(); },
      onOpacity: (o) => { this.opacity = o; },
      onPattern: (p) => this.applyPattern(p),
      onStamp: (s) => { this.stamp = s; this.erasing = false; this.pickedTool(); },
      onUndo: () => this.undo(), onClear: () => this.clearPaint(),
      onFinish: () => this.askOrFinish(), onLeave: () => this.exit(),
      onKeep: () => this.keepPainting(), onSell: () => this.finish(),
      onSave: (slot, name) => this.save(slot, name),
    });
    this.ui.tool(this.brush, this.stamp, this.erasing, this.paint);
    this.ui.matches(this.board.shape === this.wish.shape, this.board.fins === this.wish.fins, false);
    this.ui.say(this.wish.line, 'talk');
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
    const release = () => { this.down = false; };
    const letGo = () => { release(); this.kb.held.clear(); this.kb.press = false; };
    const downOn = (e: PointerEvent) => {
      if (!this.sys.isActive() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const p = pos(e);
      this.at = p; this.hover = true; this.kb.active = false;
      if (!this.canPaint || this.bay.rackAt(p.x, p.y) >= 0) return;
      this.down = true;
      this.queue.push({ ...p, lift: true });
    };
    const move = (e: PointerEvent) => {
      this.hover = e.target === canvas || this.down;
      if (this.kb.active && !this.down && !(e.movementX || e.movementY)) return;
      this.kb.active = false;
      this.at = pos(e);
      if (this.down) this.queue.push(this.at);
    };
    canvas.addEventListener('pointerdown', downOn);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', letGo);
    document.addEventListener('visibilitychange', letGo);
    const pageHide = (e: PageTransitionEvent) => { if (!e.persisted) this.settle(); };
    window.addEventListener('pagehide', pageHide);
    onKey(this, (e) => this.keyDown(e));
    onKeyUp(this, (e) => { this.kb.held.delete(e.code); if (e.code === 'Space') { this.kb.press = false; e.preventDefault(); } });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      canvas.removeEventListener('pointerdown', downOn);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', letGo);
      document.removeEventListener('visibilitychange', letGo);
      window.removeEventListener('pagehide', pageHide);
      canvas.style.cursor = '';
      audio.stopLoops();
      this.settle(); // whatever way we left, the board is paid for
    });
  }

  private keyDown(e: KeyboardEvent): void {
    if (this.leaving) return;
    if (e.code === 'Space' && this.ui.pressFocused()) return;
    if (e.code === 'Escape') {
      if (this.asking) this.keepPainting();
      else if (this.phase === 'card') { if (!this.ui.cancelReplace()) this.exit(); } else if (this.phase === 'build') { if (this.begun) this.ask(); else this.exit(); }
      return;
    }
    if (!this.canPaint) return;
    if (e.code === 'KeyZ') { e.preventDefault(); this.undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (DIRS[e.code] || e.code === 'Space') {
      e.preventDefault();
      this.ui.dropFocus();
if (!this.kb.active) { this.kb.active = true; if (!this.board.over(this.at)) this.at = { x: BOARD.x, y: BOARD.y }; }
      if (e.code !== 'Space') this.kb.held.add(e.code);
      else if (!this.down) { this.kb.press = true; this.queue.push({ ...this.at, lift: true }); }
      return;
    }
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (digit) this.ui.pressBrush(Number(digit[1]) - 1);
    else if (e.code === 'KeyE') this.ui.pressEraser();
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') this.ui.stepOpacity(e.code === 'BracketLeft' ? -1 : 1);
  }

  private get canPaint(): boolean { return this.phase === 'build' && !this.asking && !this.leaving; }

  // ------------------------------------------------------------------ choices

  private pickShape(s: ShapeId): void {
    if (!this.canPaint || this.board.shape === s) return;
    this.flush();
    this.board.setShape(s);
    audio.clank();
    this.checkWish();
  }

  private pickFins(f: FinId): void {
    if (!this.canPaint || this.board.fins === f) return;
    this.board.setFins(f);
    audio.click();
    this.checkWish();
  }

  private pickedTool(): void {
    audio.click();
    this.ui.tool(this.brush, this.stamp, this.erasing, this.paint);
  }

  private get ink(): Ink { return { paint: this.erasing ? -1 : this.paint, opacity: this.opacity / 100 }; }

  private applyPattern(p: PatternId): void {
    if (!this.canPaint) return;
    this.flush();
    this.erasing = false;
    this.ui.tool(this.brush, this.stamp, this.erasing, this.paint);
    this.board.pattern(p, this.ink);
    audio.whoosh(0.3);
    this.burst(18, parseInt(PAINTS[this.paint].hex.slice(1), 16));
    this.touched();
  }

  private undo(): void {
    if (!this.canPaint) return;
    this.flush();
    if (!this.board.canUndo) return;
    this.board.undo();
    audio.click();
    this.touched();
  }

  private clearPaint(): void {
    if (!this.canPaint || !this.board.painted) return;
    this.flush();
    this.board.clear();
    audio.rub('sand', 1);
    this.burst(18, 0xf4ead2);
    this.touched();
  }

  /** The board's paint changed. The first time, today's board is spoken for. */
  private touched(): void {
    if (!this.begun) { this.begun = true; beginDaily('surfboardDay'); this.ui.setStarted(); }
    this.ui.history(this.board.canUndo, this.board.painted);
    this.checkWish();
  }

  /** Tick off the surfer's wishes as they come true. */
  private checkWish(): void {
    const shape = this.board.shape === this.wish.shape, fins = this.board.fins === this.wish.fins, color = this.begun && this.board.shows(this.paintWished);
    this.ui.matches(shape, fins, color);
    if (color) this.once('color', `${this.wish.color.name}! You remembered.`);
    else if (shape && fins) this.once('build', `A ${this.board.shape} with those fins. That is the one.`);
  }
  private get paintWished(): number { return PAINTS.findIndex((p) => p.hex === this.wish.color.hex); }
  private once(id: string, text: string): void { if (!this.said.has(id)) { this.said.add(id); this.ui.say(text, 'good'); } }

  // ------------------------------------------------------------------ painting

  /** Drop whatever stroke is under way, after laying down what was already drawn. */
  private flush(): void {
    this.runStrokes(0);
    this.down = this.kb.press = false;
  }

  private runStrokes(dt: number): void {
    const q = this.queue; this.queue = [];
    const spray = !this.stamp && this.brush === 'spray', pressed = this.down || this.kb.press;
    if (!q.length && !(spray && pressed && this.prev)) return;
    const r = BRUSHES.find((b) => b.id === this.brush)!.r;
    // The can sprays by the clock, spread along this frame's path, so lingering builds up color.
    const mist = spray ? Math.max(1, Math.round((SPRAY.rate * dt) / Math.max(1, q.length))) : 0;
    let moved = 0;
    const work = (a: Pt, b: Pt) => {
      const p = this.board.local(a.x, a.y), n = this.board.local(b.x, b.y);
      moved += Math.hypot(b.x - a.x, b.y - a.y);
      if (spray) this.board.mist(p.x, p.y, n.x, n.y, r, mist); else this.board.drag(p.x, p.y, n.x, n.y, r);
    };
    if (!q.length) work(this.prev!, this.prev!);
    for (const p of q) {
      if (p.lift) this.board.begin(this.ink);
      if (this.stamp) { if (p.lift) this.press(p); } else work(p.lift ? p : this.prev ?? p, p);
      this.prev = p;
    }
    if (this.stamp || !this.board.landed) return;
    if (spray) audio.rub('sand', 0.25); else if (moved > 0) audio.rub(this.erasing ? 'sand' : 'brush', Math.min(1, 0.25 + moved / 30));
    this.touched();
  }

  private press(p: Pt): void {
    const at = this.board.local(p.x, p.y);
    this.board.stamp(this.stamp!, at.x, at.y);
    if (!this.board.landed) return;
    audio.stamp();
    this.touched();
  }

  private runKeys(dt: number): void {
    const k = this.kb;
    if (!k.active || this.down) return;
    let dx = 0, dy = 0;
    for (const code of k.held) { dx += DIRS[code][0]; dy += DIRS[code][1]; }
    const d = Math.hypot(dx, dy);
    if (!d) return;
    this.at = { x: Phaser.Math.Clamp(this.at.x + (dx / d) * KEY_SPEED * dt, 80, 398), y: Phaser.Math.Clamp(this.at.y + (dy / d) * KEY_SPEED * dt, 124, 204) };
    if (k.press) this.queue.push(this.at);
  }

  // ------------------------------------------------------------------ finishing, the rack and money

  private askOrFinish(): void {
    if (!this.canPaint) return;
    this.flush();
    if (this.board.painted) this.finish(); else this.ask();
  }
  private ask(): void {
    this.flush();
    this.kb.held.clear();
    this.asking = true;
    audio.click();
    this.ui.confirmFinish(this.board.painted);
  }
  private keepPainting(): void { this.asking = false; audio.click(); this.ui.closeCard(); }

  private finish(): void {
    this.asking = false;
    this.ui.closeCard();
    this.flush();
    this.touched();
    this.settle();
    this.phase = 'finish'; this.u = 0;
    this.surfer.setMood('happy');
    this.ui.say('Is it done? It is done!', 'good');
    audio.chime();
  }

  /** Sell the board exactly once, however the scene ends. */
  private settle(): void {
    if (this.paid || !this.begun) return;
    this.paid = true;
    this.made = this.board.design();
    this.sale = sellBoard(this.wish, this.board.shape, this.board.fins, this.board.shows(this.paintWished));
    state.lastSurfboard = this.made;
    payDaily(this.sale.total);
  }

  private save(slot: number, name: string): void {
    if (!this.made) return;
    saveBoardToRack(slot, this.made, name);
    audio.stamp();
    this.showRack();
  }
  private showRack(): void { this.bay.setRack(state.savedSurfboards.map((b) => b?.design ?? null)); }

  private exit(): void {
    if (this.leaving) return;
    this.leaving = true;
    if (this.sale) audio.coin(); else audio.click();
    this.cameras.main.resetFX(); // a fade-out is ignored while the opening fade-in still runs
    goTo(this, 'UpgradeShop', { pier: true });
  }

  // ------------------------------------------------------------------ loop

  update(_t: number, dms: number): void {
    if (!this.ready) return;
    const dt = Math.min(dms / 1000, 0.05);
    this.t += dt; this.u += dt;
    if (this.canPaint) { this.runKeys(dt); this.runStrokes(dt); } else if (this.phase !== 'build') this.runFinish(dt);
    this.board.render(this.phase === 'build' ? 0 : this.phase === 'card' ? 2 : this.u / 0.8);
    this.bay.update(this.t, dt);
    this.surfer.update(this.t);
    const slot = this.hover ? this.bay.rackAt(this.at.x, this.at.y) : -1;
    this.ui.rackTag(slot < 0 ? '' : rackBoard(slot)?.name ?? 'Empty place');
    this.paintTool();
    this.paintBits(dt);
  }

  private runFinish(dt: number): void {
    const b = this.board.image, rest = BOARD.y - 44;
    if (Math.random() < dt * 10) { const p = this.board.spot(); this.push({ x: p.x, y: p.y, vx: 0, vy: -4, g: 0, life: 0.6, max: 0.6, c: 0xffffff, s: 9 }); }
    if (this.phase === 'finish') {
      const k = ease((this.u - 0.9) / 0.6);
      b.y = Math.round(rest - LIFT * k);
      if (k > 0) b.setDepth(20);
      if (this.u > 1.55) { this.phase = 'card'; this.u = 0; this.ui.showResult(this.sale!, this.made!, () => this.exit()); }
    } else b.y = Math.round(rest - LIFT + (this.still ? 0 : Math.sin(this.u * 1.5) * 1.5));
  }

  // ------------------------------------------------------------------ drawing

  private paintTool(): void {
    const g = this.toolG.clear(), { x, y } = this.at;
    const live = this.canPaint && (this.kb.active || (this.hover && (this.down || (y > 114 && this.bay.rackAt(x, y) < 0))));
    this.game.canvas.style.cursor = live && !this.kb.active ? 'none' : '';
    this.board.ghostFins(live && this.board.local(x, y).x < -60);
    if (!live) return;
    const c = this.erasing ? 0xf4ead2 : parseInt(PAINTS[this.paint].hex.slice(1), 16), pressed = this.down || this.kb.press;
    if (this.stamp) {
      const mx = Math.floor(x), my = Math.floor(y);
      for (const [ox, a] of [[1, 0.35], [0, Math.max(0.4, this.opacity / 100)]] as const) { // a soft shadow, then the shape
        g.fillStyle(ox ? 0x1b1e30 : c, a);
        for (let j = -STAMP_R; j <= STAMP_R; j++) for (let i = -STAMP_R; i <= STAMP_R; i++) if (inStamp(this.stamp, i + 0.5, j + 0.5)) g.fillRect(mx + i + ox, my + j + ox, 1, 1);
      }
      return;
    }
    drawTool(g, this.erasing ? 'eraser' : this.brush === 'spray' ? 'spray' : 'brush', x, y, BRUSHES.find((b) => b.id === this.brush)!.r, c, pressed);
  }

  private push(b: Bit): void { if (this.bits.length < 120) this.bits.push(b); }
  private burst(n: number, c: number): void {
    if (this.still) return;
    for (let i = 0; i < n; i++) { const p = this.board.spot(); this.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 60, vy: -10 - Math.random() * 40, g: 150, life: 0.7, max: 0.7, c, s: 1 + (i % 2) }); }
  }

  private paintBits(dt: number): void {
    const g = this.fxG.clear();
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bits) {
      b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      const x = Math.round(b.x), y = Math.round(b.y), f = b.life / b.max;
      if (b.s === 9) { // four-point glint: opens, then closes
        const r = Math.round(Math.sin(f * Math.PI) * 4);
        g.fillStyle(0xffffff, 1).fillRect(x - r, y, r * 2 + 1, 1).fillRect(x, y - r, 1, r * 2 + 1);
        if (r > 1) g.fillStyle(0xfff2b8, 0.8).fillRect(x - 1, y - 1, 3, 3);
      } else g.fillStyle(b.c, Math.min(1, f * 1.8)).fillRect(x, y, b.s, b.s);
    }
  }
}
