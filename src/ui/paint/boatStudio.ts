// Painting a boat by hand, for Boat Look's Hull and Flag tabs: the boathouse floor with the boat hauled out on chocks (or
// its flag on a stand), the tools in your hand, and what happens to the paint when you save or walk away. The strokes
// are boatPaint.ts, and the boat is drawn by the same painter as everywhere else, so what you see is what sails.
import Phaser from 'phaser';
import { FLAG_PIC } from '../../config/boatCosmeticsData';
import { PAINTS, type BrushId, type PatternId } from '../../config/surfboardData';
import type { DecalId } from '../../config/truckStudioData';
import { state } from '../../state/GameState';
import { SaveSystem } from '../../state/SaveSystem';
import { audio } from '../../systems/AudioManager';
import { mainPaints, truckPaintwork } from '../../systems/BoatMatch';
import { boatDims, boatLayers, currentBoatLook, underPaint } from '../boatArt';
import { BOAT_MODELS } from '../boat/boatModels';
import { drawFlag, FLAG_DENSITY, FLAG_FPS, FLAG_FRAMES, FLAG_SHEET, FLAG_STILL } from '../boat/flagArt';
import { BoatStudioOverlay } from '../dom/boatStudioOverlay';
import type { PaintMode } from '../dom/paintTray';
import { addHiResTexture } from '../hires';
import { asHud } from '../hud';
import { boardPaintwork, boardThumb } from '../surf/boardArt';
import { drawTool } from '../surf/bayArt';
import { paintStudio, STUDIO_FLOOR } from '../truck/studioArt';
import { truckThumb } from '../truck/truckPicture';
import { BoatPaint } from './boatPaint';
import { PaintHand, type Pt } from './paintHand';
import { brushR, type Ink } from './paintLayer';

export type BoatSurface = 'hull' | 'flag';
const ROOM_KEY = 'truck-studio-room', BOAT_KEY = 'boat-studio-boat', CLOTH_KEY = 'boat-studio-cloth', FLAG_KEY = 'boat-studio-flag';
/** How far the hand may go: everything above the tray. */
const REACH = { x0: 20, x1: 460, y0: 34, y1: 206 };
/** The flag laid flat to paint: its top left corner, and screen pixels per picture pixel. */
const CLOTH = { x: 48, y: 46, zoom: 7 };
const HELP: Record<BoatSurface, string> = {
  hull: 'Paint the side of the hull. The coat underneath stays yours.',
  flag: 'Paint a flag, and it flies on every boat you own.',
};
/** The biggest whole-number size a boat fits the floor at. */
const hullZoom = (w: number) => Math.min(6, Math.floor(400 / w));

export interface StudioWays { /** Walk out of Boat Look. */ exit(): void; /** The card asking about unsaved paint opened or closed. */ asking(on: boolean): void }

export class BoatStudio {
  private ui: BoatStudioOverlay;
  private room: Phaser.GameObjects.Container;
  private boat: Phaser.GameObjects.Image;
  private boatTex: Phaser.Textures.CanvasTexture;
  private flag: Phaser.GameObjects.Image;
  private flagTex: Phaser.Textures.CanvasTexture[];
  private cloth: Phaser.GameObjects.Image;
  private clothTex: Phaser.Textures.CanvasTexture;
  private standG: Phaser.GameObjects.Graphics;
  private toolG: Phaser.GameObjects.Graphics;
  private hand: PaintHand;
  private paints: Record<BoatSurface, BoatPaint>;
  private on: BoatSurface | null = null;
  private asking = false;
  private gone = false;
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private t = 0;
  private flies = false;
  private readonly level = state.boatLevel;
  private readonly sources: { name: string; art: HTMLElement; paints: number[] }[];
  private source = -1;
  // What is in your hand
  private brush: BrushId = 'medium';
  private decal: DecalId | null = null;
  private mode: PaintMode = 'paint';
  private paint = 0;
  private opacity = 100;

  constructor(private scene: Phaser.Scene, private ways: StudioWays) {
    const add = scene.add, look = currentBoatLook(), dims = boatDims(this.level);
    this.paints = { hull: BoatPaint.hull(this.level, underPaint(look), look.hullArt, hullZoom(dims.w)), flag: BoatPaint.flag(look.flag, CLOTH.zoom) };
    this.sources = [
      ...(state.truckOwned ? [{ name: 'Match your truck', art: truckThumb(state.truckLook), paints: mainPaints(truckPaintwork(state.truckLook)) }] : []),
      ...state.savedSurfboards.flatMap((b) => (b ? [{ name: `Match ${b.name}`, art: boardThumb(b.design, 40, false), paints: mainPaints(boardPaintwork(b.design)) }] : [])),
    ];

    if (!scene.textures.exists(ROOM_KEY)) scene.textures.addCanvas(ROOM_KEY, paintStudio());
    const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    this.boatTex = addHiResTexture(scene, BOAT_KEY, canvas(dims.w, dims.h), 1);
    this.clothTex = addHiResTexture(scene, CLOTH_KEY, canvas(FLAG_PIC.w, FLAG_PIC.h), 1);
    this.flagTex = Array.from({ length: FLAG_FRAMES }, (_, i) => addHiResTexture(scene, `${FLAG_KEY}-${i}`, canvas(FLAG_SHEET.w, FLAG_SHEET.h), FLAG_DENSITY));
    this.standG = add.graphics();
    this.flag = add.image(0, 0, `${FLAG_KEY}-${FLAG_STILL}`).setOrigin(FLAG_SHEET.pole / FLAG_SHEET.w, 1);
    this.boat = add.image(0, 0, BOAT_KEY).setOrigin(0);
    this.cloth = add.image(CLOTH.x, CLOTH.y, CLOTH_KEY).setOrigin(0).setScale(CLOTH.zoom);
    this.toolG = asHud(add.graphics());
    this.room = add.container(0, 0, [add.image(0, 0, ROOM_KEY).setOrigin(0), this.standG, this.flag, this.boat, this.cloth, this.toolG]).setDepth(50).setVisible(false);

    this.ui = new BoatStudioOverlay(scene, { opacity: this.opacity, sources: this.sources }, {
      onPaint: (i) => { this.paint = i; this.mode = 'paint'; this.picked(); },
      onBrush: (b) => { this.brush = b; this.decal = null; this.picked(); },
      onEraser: () => { this.mode = this.mode === 'erase' ? 'paint' : 'erase'; this.decal = null; this.picked(); },
      onOpacity: (o) => { this.opacity = o; },
      onPattern: (p) => this.pattern(p),
      onStamp: (d) => { this.decal = d; this.mode = 'paint'; this.picked(); },
      onUndo: () => this.undo(), onClear: () => this.clear(),
      onSource: (i) => this.pickSource(i), onMatch: () => this.match(),
      onSave: () => this.save(), onLeave: () => this.leave(),
      onStay: () => this.stay(), onSaveAndLeave: () => { this.save(); this.exit(); }, onDrop: () => this.exit(),
    });
    this.ui.tool(this.brush, this.decal, this.mode, this.paint);
    const home = () => this.home, now = () => this.paints[this.on ?? 'hull'];
    this.hand = new PaintHand(scene, {
      target: {
        local: (x, y) => this.local(x, y), over: (p) => { const q = this.local(p.x, p.y); return now().over(q.x, q.y); }, begin: () => now().begin(this.ink),
        drag: (ax, ay, bx, by, r) => now().drag(ax, ay, bx, by, r), mist: (ax, ay, bx, by, r, n) => now().mist(ax, ay, bx, by, r, n),
      },
      get home() { return home(); }, bounds: REACH, live: () => this.live,
    });
  }

  // ---------- opening and closing ----------

  /** Paint this, or null to go back to the harbor. Paint that isn't saved waits here either way. */
  open(on: BoatSurface | null): void {
    if (this.on) this.flush();
    this.on = on;
    this.hand.dropKeys();
    this.ui.show(on !== null);
    this.room.setVisible(on !== null);
    if (!on) { this.scene.game.canvas.style.cursor = ''; return; }
    this.paints.hull.setUnder(underPaint(currentBoatLook()));
    this.ui.say(HELP[on]);
    this.arrange();
    this.render();
    this.changed();
  }
  get art(): { hullArt: string | null; flag: string | null } { return { hullArt: this.paints.hull.art, flag: this.paints.flag.art }; }
  /** Leaving now would lose paint. */
  get unsaved(): boolean { return this.paints.hull.changed || this.paints.flag.changed; }

  leave(): void {
    if (this.asking || this.gone) return;
    if (this.on) this.flush();
    if (!this.unsaved) { this.exit(); return; }
    this.hand.dropKeys();
    this.asking = true;
    audio.click();
    this.ways.asking(true);
    this.ui.askLeave();
  }
  private stay(): void { this.asking = false; audio.click(); this.ui.closeCard(); this.ways.asking(false); }
  private exit(): void { if (this.gone) return; this.gone = true; audio.click(); this.ways.exit(); }

  private save(): void {
    if (this.gone) return;
    if (this.on) this.flush();
    const hull = this.paints.hull.keep();
    if (hull) state.boatArt[this.level] = hull; else delete state.boatArt[this.level];
    state.flag = this.paints.flag.keep();
    SaveSystem.save();
    audio.chime();
    this.ui.say(state.flag ? 'Saved. The flag flies on every boat you own.' : 'Saved. That is your boat now.');
    this.changed();
  }

  // ---------- the hand ----------

  private get live(): boolean { return this.on !== null && !this.asking && !this.gone; }
  private get ink(): Ink { return { paint: this.mode === 'paint' ? this.paint : -1, opacity: this.opacity / 100 }; }
  private get zoom(): number { return this.on === 'flag' ? CLOTH.zoom : this.paints.hull.spec.zoom; }
  /** Where the boat's origin stands on screen: the middle of the hull at its waterline. */
  private get berth(): Pt & { zoom: number } {
    const m = BOAT_MODELS[this.level - 1], zoom = this.on === 'flag' ? 2 : this.paints.hull.spec.zoom;
    let keel = 0;
    for (let x = m.x0; x <= m.x1; x++) keel = Math.max(keel, Math.round(m.bot(x)) + 2);
    return { x: this.on === 'flag' ? 342 : 240, y: STUDIO_FLOOR - 4 - keel * zoom, zoom };
  }
  /** Screen to the picture's own pixels, from its origin. */
  private local(x: number, y: number): Pt {
    const z = this.zoom, o = this.origin;
    return { x: (x - o.x) / z, y: (y - o.y) / z };
  }
  private get origin(): Pt { return this.on === 'flag' ? { x: CLOTH.x + (FLAG_PIC.w / 2) * CLOTH.zoom, y: CLOTH.y + (FLAG_PIC.h / 2) * CLOTH.zoom } : this.berth; }
  private get home(): Pt { const o = this.origin, m = this.paints[this.on ?? 'hull'].spec.mid; return { x: o.x + m.x * this.zoom, y: o.y + m.y * this.zoom }; }

  /** Every key while painting. False when the scene may use it. */
  key(e: KeyboardEvent): boolean {
    if (this.gone) return true;
    const at = document.activeElement;
    if (e.code === 'Space' && at instanceof HTMLButtonElement) { at.click(); return true; }
    if (e.code === 'Escape' && this.asking) { this.stay(); return true; }
    if (!this.live) return this.asking;
    if (e.code === 'KeyZ') { e.preventDefault(); this.undo(); return true; }
    if (e.ctrlKey || e.metaKey || e.altKey) return true;
    if (this.hand.key(e)) { this.ui.dropFocus(); return true; }
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (digit) this.ui.pressBrush(Number(digit[1]) - 1);
    else if (e.code === 'KeyE') this.ui.pressEraser();
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') this.ui.stepOpacity(e.code === 'BracketLeft' ? -1 : 1);
    else return false;
    return true;
  }

  // ---------- tools ----------

  private get now(): BoatPaint { return this.paints[this.on ?? 'hull']; }
  private picked(): void { audio.click(); this.ui.tool(this.brush, this.decal, this.mode, this.paint); }
  /** Lay down what was already drawn, then let go. */
  private flush(): void { this.runStrokes(0); this.hand.lift(); }

  private pattern(p: PatternId): void {
    if (!this.live) return;
    this.flush();
    this.mode = 'paint';
    this.ui.tool(this.brush, this.decal, this.mode, this.paint);
    this.now.pattern(p, this.ink);
    audio.whoosh(0.3);
    this.changed();
  }
  private clear(): void {
    if (!this.live) return;
    this.flush();
    this.now.clear();
    audio.rub('sand', 1);
    this.ui.say(this.on === 'flag' ? 'Bare cloth. Without paint, no flag flies.' : 'Back to the coat underneath.');
    this.changed();
  }
  private undo(): void {
    if (!this.live) return;
    this.flush();
    if (!this.now.layer.canUndo) return;
    this.now.layer.undo();
    audio.click();
    this.changed();
  }
  private pickSource(i: number): void {
    if (!this.live) return;
    this.source = i;
    this.paint = this.sources[i].paints[0];
    this.mode = 'paint';
    this.ui.matched(i, this.sources[i].paints);
    this.ui.say('Its four main colors are first on the shelf.');
    this.picked();
  }
  private match(): void {
    if (!this.live || this.source < 0) return;
    this.flush();
    for (const p of [this.paints.hull, this.paints.flag]) p.match(this.sources[this.source].paints);
    audio.whoosh(0.3);
    this.ui.say('Painted to match. Each tab has its own undo.');
    this.changed();
  }

  private runStrokes(dt: number): void {
    const spray = !this.decal && this.brush === 'spray', layer = this.now.layer;
    const moved = this.hand.work(dt, { r: brushR(this.brush), spray, press: this.decal && ((p) => this.press(p)) });
    if (moved === null || this.decal || !layer.landed) return;
    if (spray) audio.rub('sand', 0.25); else if (moved > 0) audio.rub(this.mode === 'paint' ? 'brush' : 'sand', Math.min(1, 0.25 + moved / 30));
    this.changed();
  }
  private press(p: Pt): void {
    const at = this.local(p.x, p.y);
    this.now.decal(this.decal!, at.x, at.y);
    if (!this.now.layer.landed) return;
    audio.stamp();
    this.changed();
  }
  private changed(): void { this.ui.state({ canUndo: this.now.layer.canUndo, painted: this.now.painted, changed: this.unsaved }); }

  // ---------- drawing ----------

  update(dt: number): void {
    if (!this.on) return;
    if (this.live) { this.hand.step(dt); this.runStrokes(dt); }
    if (this.paints.hull.layer.dirty || this.paints.flag.layer.dirty) this.render();
    this.t += this.still ? 0 : dt;
    this.flag.setVisible(this.flies).setTexture(`${FLAG_KEY}-${this.still ? FLAG_STILL : Math.floor(this.t * FLAG_FPS) % FLAG_FRAMES}`);
    this.paintTool();
  }

  /** Put the boat on its chocks, and the flag on its stand when that is what you paint. */
  private arrange(): void {
    const { x, y, zoom } = this.berth, m = BOAT_MODELS[this.level - 1], g = this.standG.clear(), flag = this.on === 'flag';
    this.boat.setScale(zoom).setPosition(x - (m.w / 2) * zoom, y - (m.h - m.below) * zoom);
    this.flag.setScale(zoom).setPosition(x + m.flagPost.x * zoom, y + m.flagPost.y * zoom);
    this.cloth.setVisible(flag);
    if (m.flagPost.roof) this.room.moveBelow(this.flag, this.boat); else this.room.moveAbove(this.flag, this.boat);
    const box = (bx: number, by: number, w: number, h: number, c: number, a = 1) => g.fillStyle(c, a).fillRect(Math.round(bx), Math.round(by), Math.round(w), Math.round(h));
    for (const side of [-1, 1]) {
      // Each chock comes up to meet the keel where it stands.
      const at = Math.round((side < 0 ? m.x0 : m.x1) * 0.46), foot = y + (Math.round(m.bot(at)) + 1) * zoom, w = 5 * zoom, left = x + at * zoom - w / 2, h = STUDIO_FLOOR + 3 - foot + 3;
      box(left - 1, foot - 4, w + 2, h + 2, 0x20142c); box(left, foot - 3, w, h, 0x8a5a34); box(left, foot - 3, w, 1, 0xd0a068); box(left, foot - 3, 1, h, 0xb07c4a);
    }
    if (!flag) return;
    // The stand: a pole up from the floor cloth, with the flag laced to it.
    const right = CLOTH.x + FLAG_PIC.w * CLOTH.zoom, bottom = CLOTH.y + FLAG_PIC.h * CLOTH.zoom;
    box(right - 14, STUDIO_FLOOR + 2, 38, 5, 0x20142c); box(right - 13, STUDIO_FLOOR + 3, 36, 3, 0x8a5a34); box(right - 13, STUDIO_FLOOR + 3, 36, 1, 0xd0a068);
    box(right + 1, CLOTH.y - 8, 7, STUDIO_FLOOR - CLOTH.y + 12, 0x20142c); box(right + 2, CLOTH.y - 7, 5, STUDIO_FLOOR - CLOTH.y + 10, 0xb07c4a); box(right + 2, CLOTH.y - 7, 2, STUDIO_FLOOR - CLOTH.y + 10, 0xe0c090);
    box(right, CLOTH.y - 14, 9, 8, 0x20142c); box(right + 1, CLOTH.y - 13, 7, 6, 0xd4a83a); box(right + 1, CLOTH.y - 13, 4, 2, 0xffe08a);
    box(CLOTH.x - 2, CLOTH.y - 2, right - CLOTH.x + 4, bottom - CLOTH.y + 4, 0x141020);
    for (const ly of [CLOTH.y + 5, bottom - 8]) box(right, ly, 9, 3, 0xf4ead2);
  }

  private render(): void {
    const hull = this.paints.hull, flag = this.paints.flag, look = currentBoatLook(), px = flag.pixels;
    const ctx = this.boatTex.getContext(), { back, front } = boatLayers(look, hull.pixels), m = BOAT_MODELS[this.level - 1];
    // The grids overwrite, so the front goes on through a canvas of its own.
    ctx.clearRect(0, 0, m.w, m.h);
    for (const grid of [back, front]) {
      const layer = Object.assign(document.createElement('canvas'), { width: m.w, height: m.h });
      grid.paint(layer.getContext('2d')!);
      ctx.drawImage(layer, 0, 0);
    }
    this.boatTex.refresh();
    this.flies = px.some((c) => c >= 0);
    if (this.flies) this.flagTex.forEach((t, i) => { drawFlag(t.getSourceImage() as HTMLCanvasElement, px, i); t.refresh(); });
    const cloth = this.clothTex.getContext(), img = cloth.createImageData(FLAG_PIC.w, FLAG_PIC.h), area = flag.spec.inside.length;
    for (let i = 0; i < area; i++) { const c = flag.shown(i); img.data.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], i * 4); }
    cloth.putImageData(img, 0, 0); this.clothTex.refresh();
    hull.layer.dirty = flag.layer.dirty = false;
  }

  private paintTool(): void {
    const g = this.toolG.clear(), { hover, down, keys, pressed, at: { x, y } } = this.hand;
    const live = this.live && (keys || (hover && (down || (y > REACH.y0 && y < REACH.y1 && x > REACH.x0 && x < REACH.x1))));
    this.scene.game.canvas.style.cursor = live && !keys ? 'none' : '';
    if (!live) return;
    const c = this.mode === 'paint' ? parseInt(PAINTS[this.paint].hex.slice(1), 16) : 0xf4ead2;
    if (!this.decal) { drawTool(g, this.mode !== 'paint' ? 'eraser' : this.brush === 'spray' ? 'spray' : 'brush', x, y, brushR(this.brush), c, pressed); return; }
    // The decal as it will land, on the picture's own pixels.
    const p = this.local(x, y), z = this.zoom, o = this.origin, paint = this.now, r = Math.ceil(paint.spec.decalR), mx = Math.floor(p.x), my = Math.floor(p.y);
    for (const [off, color, a] of [[1, 0x1b1e30, 0.35], [0, c, Math.max(0.4, this.opacity / 100)]] as const) {
      g.fillStyle(color, a);
      for (let py = my - r; py <= my + r; py++) for (let px = mx - r; px <= mx + r; px++) if (paint.inks(this.decal, px + 0.5 - mx, py + 0.5 - my)) g.fillRect(o.x + px * z + off, o.y + py * z + off, z, z);
    }
  }
}
