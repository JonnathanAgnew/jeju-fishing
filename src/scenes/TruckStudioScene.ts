// The Food Truck's paint studio: free, untimed and never judged. Sand the rust, paint anything that takes paint, and
// keep the look when you like it. The painting rules are ui/paint/truckPaint.ts; the picture and its rust are
// systems/TruckLook.ts. Nothing here touches money, the day or a side game.
import Phaser from 'phaser';
import { PAINTS, type BrushId, type PatternId } from '../config/surfboardData';
import { STUDIO_ZOOM, TRUCK_PIC, type DecalId } from '../config/truckStudioData';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { noteNews } from '../systems/News';
import type { PaintMode } from '../ui/dom/paintTray';
import { TruckStudioOverlay } from '../ui/dom/truckStudioOverlay';
import { addHiResTexture } from '../ui/hires';
import { PaintHand, type Pt } from '../ui/paint/paintHand';
import { brushR, type Ink } from '../ui/paint/paintLayer';
import { decalInks, TruckPaint } from '../ui/paint/truckPaint';
import { drawTool } from '../ui/surf/bayArt';
import { paintStudio, STUDIO_TRUCK } from '../ui/truck/studioArt';
import { truckPixels } from '../ui/truck/truckPixels';
import { asHud } from '../ui/hud';
import { goTo, onKey } from '../ui/widgets';

const { w: W, h: H } = TRUCK_PIC, Z = STUDIO_ZOOM, TRUCK_KEY = 'truck-studio-truck', ROOM_KEY = 'truck-studio-room';
/** How far the hand may go: the truck and a little around it, above the tray. */
const REACH = { x0: 40, x1: 440, y0: 34, y1: 206 };
interface Bit { x: number; y: number; vx: number; vy: number; life: number; c: number }

export class TruckStudioScene extends Phaser.Scene {
  private ui!: TruckStudioOverlay;
  private truck!: TruckPaint;
  private tex!: Phaser.Textures.CanvasTexture;
  private hand!: PaintHand;
  private toolG!: Phaser.GameObjects.Graphics;
  private fxG!: Phaser.GameObjects.Graphics;
  private bits: Bit[] = [];
  private leaving = false;
  private asking = false;
  private still = false;
  // What is in your hand
  private brush: BrushId = 'large';
  private decal: DecalId | null = null;
  private mode: PaintMode = 'sand';
  private paint = 0;
  private opacity = 100;

  constructor() { super('TruckStudio'); }

  create(): void {
    this.leaving = this.asking = false; this.bits = [];
    this.brush = 'large'; this.decal = null; this.mode = 'sand'; this.opacity = 100;
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.cameras.main.fadeIn(300, 23, 20, 28);
    audio.setAmbient('day');
    this.truck = new TruckPaint(state.truckLook);
    if (!this.truck.layer.worn) this.mode = 'paint';

    if (!this.textures.exists(ROOM_KEY)) this.textures.addCanvas(ROOM_KEY, paintStudio());
    this.add.image(0, 0, ROOM_KEY).setOrigin(0);
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    this.tex = addHiResTexture(this, TRUCK_KEY, canvas, 1 / Z);
    this.add.image(STUDIO_TRUCK.x, STUDIO_TRUCK.y, TRUCK_KEY);
    this.toolG = asHud(this.add.graphics());
    this.fxG = this.add.graphics();

    this.ui = new TruckStudioOverlay(this, this.opacity, {
      onPaint: (i) => { this.paint = i; this.mode = 'paint'; this.picked(); },
      onBrush: (b) => { this.brush = b; this.decal = null; this.picked(); },
      onEraser: () => { this.mode = this.mode === 'erase' ? 'paint' : 'erase'; this.decal = null; this.picked(); },
      onSand: () => { this.mode = this.mode === 'sand' ? 'paint' : 'sand'; this.decal = null; this.picked(); },
      onOpacity: (o) => { this.opacity = o; },
      onPattern: (p) => this.pattern(p),
      onStamp: (d) => { this.decal = d; this.mode = 'paint'; this.picked(); },
      onUndo: () => this.undo(),
      onClear: () => this.whole(() => this.truck.clear()),
      onRestore: () => this.whole(() => this.truck.restoreAll(), 'Not a speck of rust left.'),
      onSave: () => this.save(), onLeave: () => this.leave(),
      onStay: () => this.stay(), onSaveAndLeave: () => { this.save(); this.exit(); }, onDrop: () => this.exit(),
    });
    this.ui.tool(this.brush, this.decal, this.mode, this.paint);
    const t = this.truck;
    this.hand = new PaintHand(this, {
      target: {
        local: (x, y) => this.local(x, y), over: (p) => { const q = this.local(p.x, p.y); return t.over(q.x, q.y); }, begin: () => t.begin(this.ink),
        drag: (ax, ay, bx, by, r) => t.drag(ax, ay, bx, by, r), mist: (ax, ay, bx, by, r, n) => t.mist(ax, ay, bx, by, r, n),
      },
      home: { x: STUDIO_TRUCK.x + 60, y: STUDIO_TRUCK.y + 36 }, bounds: REACH, live: () => this.canPaint,
    });
    onKey(this, (e) => this.keyDown(e));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => audio.stopLoops());
    this.changed();
  }

  private local(x: number, y: number): Pt { return { x: x - STUDIO_TRUCK.x, y: y - STUDIO_TRUCK.y }; }
  private get canPaint(): boolean { return !this.asking && !this.leaving; }
  private get ink(): Ink { return { paint: this.mode === 'paint' ? this.paint : -1, opacity: this.mode === 'sand' ? 1 : this.opacity / 100, sand: this.mode === 'sand' }; }

  private keyDown(e: KeyboardEvent): void {
    if (this.leaving || (e.code === 'Space' && this.ui.pressFocused())) return;
    if (e.code === 'Escape') { if (this.asking) this.stay(); else this.leave(); return; }
    if (!this.canPaint) return;
    if (e.code === 'KeyZ') { e.preventDefault(); this.undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.hand.key(e)) { this.ui.dropFocus(); return; }
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (digit) this.ui.pressBrush(Number(digit[1]) - 1);
    else if (e.code === 'KeyE') this.ui.pressEraser();
    else if (e.code === 'KeyQ') this.ui.pressSanding();
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') this.ui.stepOpacity(e.code === 'BracketLeft' ? -1 : 1);
  }

  // ---------- tools ----------

  private picked(): void { audio.click(); this.ui.tool(this.brush, this.decal, this.mode, this.paint); }

  /** Lay down what was already drawn, then let go. */
  private flush(): void { this.runStrokes(0); this.hand.lift(); }

  private pattern(p: PatternId): void {
    if (!this.canPaint) return;
    this.flush();
    this.mode = 'paint';
    this.ui.tool(this.brush, this.decal, this.mode, this.paint);
    this.truck.pattern(p, this.ink);
    audio.whoosh(0.3);
    this.changed();
  }
  private whole(work: () => void, line?: string): void {
    if (!this.canPaint) return;
    this.flush();
    work();
    audio.rub('sand', 1);
    for (let i = 0; i < 40; i++) this.dust({ x: 60 + Math.random() * 360, y: 60 + Math.random() * 120 });
    if (line) this.ui.say(line);
    this.changed();
  }
  private undo(): void {
    if (!this.canPaint) return;
    this.flush();
    if (!this.truck.layer.canUndo) return;
    this.truck.layer.undo();
    audio.click();
    this.changed();
  }

  private runStrokes(dt: number): void {
    const spray = !this.decal && this.brush === 'spray', layer = this.truck.layer;
    const moved = this.hand.work(dt, { r: brushR(this.brush), spray, press: this.decal && ((p) => this.press(p)) });
    if (moved === null || this.decal || !layer.landed) return;
    if (spray) audio.rub('sand', 0.25); else if (moved > 0) audio.rub(this.mode === 'paint' ? 'brush' : 'sand', Math.min(1, 0.25 + moved / 30));
    if (this.mode === 'sand' && moved > 0) this.dust(this.hand.at);
    this.changed();
  }
  private press(p: Pt): void {
    const at = this.local(p.x, p.y);
    this.truck.decal(this.decal!, at.x, at.y);
    if (!this.truck.layer.landed) return;
    audio.stamp();
    this.changed();
  }
  private changed(): void {
    const l = this.truck.layer;
    this.ui.state({ canUndo: l.canUndo, painted: l.painted, worn: l.worn, changed: this.truck.changed });
  }

  // ---------- keeping it ----------

  private save(): void {
    if (this.leaving) return;
    this.flush();
    this.truck.save(state);
    noteNews(state, { kind: 'repainted' });
    SaveSystem.save();
    audio.chime();
    this.ui.say('Saved. That is your truck now.');
    this.changed();
  }
  private leave(): void {
    if (!this.canPaint) return;
    this.flush();
    if (!this.truck.changed) { this.exit(); return; }
    this.hand.dropKeys();
    this.asking = true;
    audio.click();
    this.ui.askLeave();
  }
  private stay(): void { this.asking = false; audio.click(); this.ui.closeCard(); }
  private exit(): void {
    if (this.leaving) return;
    this.leaving = true;
    audio.click();
    this.cameras.main.resetFX(); // a fade-out is ignored while the opening fade-in still runs
    goTo(this, 'UpgradeShop');
  }

  // ---------- drawing ----------

  update(_t: number, ms: number): void {
    const dt = Math.min(ms / 1000, 0.05);
    if (this.canPaint) { this.hand.step(dt); this.runStrokes(dt); }
    if (this.truck.layer.dirty) this.render();
    this.paintTool();
    this.paintDust(dt);
  }

  private render(): void {
    const ctx = this.tex.getContext(), img = ctx.createImageData(W, H);
    img.data.set(truckPixels(this.truck.picture));
    ctx.putImageData(img, 0, 0); this.tex.refresh();
    this.truck.layer.dirty = false;
  }

  private paintTool(): void {
    const g = this.toolG.clear(), { hover, down, keys, pressed, at: { x, y } } = this.hand;
    const live = this.canPaint && (keys || (hover && (down || (y > REACH.y0 && y < REACH.y1 && x > REACH.x0 && x < REACH.x1))));
    this.game.canvas.style.cursor = live && !keys ? 'none' : '';
    if (!live) return;
    const c = this.mode === 'paint' ? parseInt(PAINTS[this.paint].hex.slice(1), 16) : 0xf4ead2;
    if (!this.decal) { drawTool(g, this.mode !== 'paint' ? 'eraser' : this.brush === 'spray' ? 'spray' : 'brush', x, y, brushR(this.brush), c, pressed); return; }
    // The decal as it will land, on the truck's own pixels.
    const p = this.local(x, y), cx = p.x / Z, cy = p.y / Z;
    for (const [o, color, a] of [[1, 0x1b1e30, 0.35], [0, c, Math.max(0.4, this.opacity / 100)]] as const) {
      g.fillStyle(color, a);
      for (let py = Math.floor(cy) - 10; py <= cy + 10; py++) for (let px = Math.floor(cx) - 10; px <= cx + 10; px++) {
        if (decalInks(this.decal, px + 0.5 - cx, py + 0.5 - cy)) g.fillRect(STUDIO_TRUCK.x + px * Z + o, STUDIO_TRUCK.y + py * Z + o, Z, Z);
      }
    }
  }

  private dust(p: Pt): void {
    if (this.still || this.bits.length > 90) return;
    for (let i = 0; i < 2; i++) this.bits.push({ x: p.x + (Math.random() - 0.5) * 12, y: p.y + (Math.random() - 0.5) * 8, vx: (Math.random() - 0.5) * 40, vy: -Math.random() * 25, life: 0.7, c: [0x9a5230, 0xd8b088, 0xf0e0c8][Math.floor(Math.random() * 3)] });
  }
  private paintDust(dt: number): void {
    const g = this.fxG.clear();
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bits) { b.vy += 110 * dt; b.x += b.vx * dt; b.y += b.vy * dt; g.fillStyle(b.c, Math.min(1, b.life * 2.4)).fillRect(Math.round(b.x), Math.round(b.y), 2, 2); }
  }
}
