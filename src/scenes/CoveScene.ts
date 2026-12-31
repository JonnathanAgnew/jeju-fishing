// The cove at the end of the crossing. Walk, lie in the hammock, fish with nothing at stake, pet the cat, and look at
// the photo by the door: it is this view. Then the credits, and the choice to stay or sail home. Nothing here is
// worth anything: no money, no records, no day passes.
import Phaser from 'phaser';
import { COVE, COVE_ACTIONS, COVE_LEAVE, CREDITS_SEC, LAZY_FISHING, LOOK, PHOTO_VIEW, type CoveSpot } from '../config/endingData';
import { fishTexture, SPECIES } from '../config/fishData';
import { GAME_WIDTH, RENDER_ZOOM } from '../config/gameConfig';
import { attachBackdrop, backdropModule, captureArt, showArt } from '../render3d/backdrop';
import type { CoveSet, CoveState } from '../render3d/screens/cove';
import { catLookOf } from '../systems/CatCare';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { CoveWalk } from '../systems/CoveWalk';
import { goAshore } from '../systems/TackleBox';
import { makeAvatar, playAvatar } from '../ui/avatarArt';
import { BoatView, currentBoatLook, ROD_COLORS } from '../ui/boatArt';
import { buildCat } from '../ui/cat/paintCat';
import { paintBeach, paintFar, paintHammock, paintHouse, paintJetty, paintLagoon, paintNear, paintPalms, paintSky, SUN } from '../ui/ending/coveArt';
import { mountCove, type CoveOverlay } from '../ui/ending/coveOverlay';
import { PRESS_KEYS, SkipHint } from '../ui/ending/holdSkip';
import { photoPicture } from '../ui/ending/keepsakes';
import { clamp01, lerp, type Piece, smooth } from '../ui/paint/pixels';
import { addHiResTexture } from '../ui/hires';
import { PauseMenu } from '../ui/PauseMenu';
import { light, Shimmer } from '../ui/screens/shine';
import { drawCat, idle } from '../ui/shop/catStyle';
import { drawHeart } from '../ui/shop/harborArt';
import { goTo, onKey, onKeyUp } from '../ui/widgets';

const COVE_3D = backdropModule<CoveState>(() => import('../render3d/Extras3D').then((m) => m.CoveSet));

/** What a click lands on: [left, top, right, bottom] in world units. */
const TARGETS: [CoveSpot, number, number, number, number][] = [
  ['photo', COVE.house.frame.x - 8, COVE.house.frame.y - 9, COVE.house.frame.x + 8, COVE.house.frame.y + 9],
  ['cat', COVE.spots.cat - 13, 204, COVE.spots.cat + 13, 230],
  ['hammock', COVE.hammock.x0, COVE.hammock.y - 4, COVE.hammock.x1, COVE.hammock.y + 26],
  ['boat', 44, 176, 132, 216],
  ['fish', 0, 180, 42, 250],
];
const IN_HAMMOCK = 3; // how much further it sags with you in it
type Act = 'here' | 'look' | 'credits' | 'choice' | 'leaving';

export class CoveScene extends Phaser.Scene {
  walk!: CoveWalk;
  /** What is going on: walking about, holding the photo up, the credits, or choosing where to go. */
  act: Act = 'here';
  /** Seconds into the look or the credits. */
  clock = 0;
  private t = 0;
  private step = -1;
  private seen = false;
  private moved = false;
  private held = new Set<string>();
  /** Press keys that are physically down, paused or not. */
  private pressing = new Set<string>();
  /** The choice after the credits has taken keyboard focus. */
  private chosen = false;
  private ui!: CoveOverlay;
  private pause!: PauseMenu;
  private skip!: SkipHint;
  private me!: Phaser.GameObjects.Sprite;
  private slung!: { empty: Phaser.GameObjects.Image; back: Phaser.GameObjects.Image; front: Phaser.GameObjects.Image };
  private pen!: Phaser.GameObjects.Graphics;
  private catPen!: Phaser.GameObjects.Graphics;
  private glint!: Shimmer;
  private fish: { img: Phaser.GameObjects.Image; t: number; line: string } | null = null;
  private hearts: { x: number; t: number }[] = [];

  constructor() { super('Cove'); }

  create(): void {
    this.act = 'here'; this.clock = 0; this.t = 0; this.step = -1; this.seen = false; this.moved = false;
    this.held.clear(); this.pressing.clear(); this.fish = null; this.hearts = [];
    this.walk = new CoveWalk();
    goAshore(state);
    SaveSystem.save();
    this.input.enabled = true;
    const cam = this.cameras.main;
    cam.setOrigin(0, 0).setZoom(RENDER_ZOOM).setScroll(0, 0).setBackgroundColor(0x4d62a4);
    cam.fadeIn(900, 23, 20, 28);
    audio.setAmbient('sea');

    const art = captureArt(this, () => this.buildPlace());
    this.buildPeople();
    attachBackdrop<CoveState, CoveSet>(this, {
      module: COVE_3D,
      state: () => ({ boat: currentBoatLook() }),
      on3d: (on) => { showArt(this, art.objects, !on); cam.setBackgroundColor(on ? 'rgba(0,0,0,0)' : 0x4d62a4); },
    });

    this.ui = mountCove(this, { act: () => this.use(), stay: () => this.stay(), home: () => this.home() });
    this.pause = new PauseMenu(this, () => this.act !== 'leaving');
    this.skip = new SkipHint(this, () => this.act === 'credits' && !this.pause.paused);
    this.keys();
    this.pointer();
    this.place();
  }

  // ---------- the place ----------
  private put(key: string, p: Piece, depth: number): Phaser.GameObjects.Image {
    if (!this.textures.exists(key)) addHiResTexture(this, key, p.canvas);
    return this.add.image(p.x, p.foot, key).setOrigin(0, 1).setDepth(depth);
  }

  private buildPlace(): void {
    this.put('cove-sky', { canvas: paintSky(), x: 0, foot: COVE.horizon + 2 }, 0);
    paintFar().forEach((p, i) => this.put(`cove-far-${i}`, p, 1));
    this.put('cove-lagoon', paintLagoon(), 2);
    this.glint = new Shimmer(this, { x: SUN.x, top: COVE.horizon, bottom: 214, color: 0xffecb8, swell: 0xd8fff0, k: 0.42 });
    this.glint.g.setDepth(2.5);
    paintNear().forEach((p, i) => this.put(`cove-near-${i}`, p, 3));
    new BoatView(this, COVE.boat.x, COVE.boat.y, currentBoatLook()).setRodVisible(false).setDepth(4);
    this.put('cove-beach', paintBeach(), 5);
    this.put('cove-jetty', paintJetty(), 6);
    paintPalms().forEach((p, i) => this.put(`cove-palm-${i}`, p, 6));
    this.put('cove-house', paintHouse(photoPicture()), 6);
    light(this, COVE.house.x + 24, 191, 34, 0xffb45a, 0.4).setDepth(6.5);
    light(this, COVE.house.door + 28, 184, 22, 0xffc470, 0.45).setDepth(6.5);
  }

  private buildPeople(): void {
    const { x0, y, sag } = COVE.hammock, sling = (key: string, deep: number, front: boolean, depth: number) => {
      const canvas = paintHammock(deep, front);
      return this.put(key, { canvas, x: x0, foot: y + canvas.height / RENDER_ZOOM - 2 }, depth);
    };
    this.slung = { empty: sling('cove-sling', sag, false, 7), back: sling('cove-sling-low', sag + IN_HAMMOCK, false, 7), front: sling('cove-sling-front', sag + IN_HAMMOCK, true, 9) };
    this.catPen = this.add.graphics().setDepth(7.5);
    this.me = makeAvatar(this, this.walk.x, this.walk.y).setDepth(8);
    this.pen = this.add.graphics().setDepth(10);
  }

  // ---------- input ----------
  private keys(): void {
    onKey(this, (e) => {
      if (PRESS_KEYS.has(e.code)) this.pressing.add(e.code);
      if (e.code === 'Escape' || e.code === 'KeyP') { this.pause.toggle(); return; }
      if (this.pause.paused) return;
      this.held.add(e.code);
      if (e.code === 'KeyE') { this.use(); return; }
      if (!PRESS_KEYS.has(e.code) || this.act === 'credits') return;
      // onKey cancels Space, so a focused button never gets its own click from it. Enter still does.
      const button = document.activeElement;
      if (!(button instanceof HTMLButtonElement)) this.use();
      else if (e.code === 'Space') button.click();
    });
    onKeyUp(this, (e) => { this.held.delete(e.code); this.pressing.delete(e.code); });
    const drop = () => { this.held.clear(); this.pressing.clear(); };
    window.addEventListener('blur', drop);
    // The Journal pauses the scene, and a paused scene never hears the key that opened it come up.
    this.events.on(Phaser.Scenes.Events.PAUSE, drop);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { window.removeEventListener('blur', drop); this.events.off(Phaser.Scenes.Events.PAUSE, drop); });
  }

  private target(p: Phaser.Input.Pointer): CoveSpot | null {
    const x = p.x / RENDER_ZOOM, y = p.y / RENDER_ZOOM;
    return TARGETS.find(([, l, t, r, b]) => x >= l && x <= r && y >= t && y <= b)?.[0] ?? null;
  }
  private pointer(): void {
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      if (this.act !== 'here' || this.pause.paused) return;
      const spot = this.target(p);
      if (spot && spot === this.walk.near && this.walk.mode !== 'walk') { this.use(); return; }
      if (this.fish) return;
      this.moved = true;
      this.walk.walkTo(spot ? COVE.spots[spot] : p.x / RENDER_ZOOM, spot);
    });
    const hover = () => this.input.manager.setDefaultCursor(this.act === 'here' && this.target(this.input.activePointer) ? 'pointer' : '');
    this.events.on(Phaser.Scenes.Events.UPDATE, hover);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.events.off(Phaser.Scenes.Events.UPDATE, hover); this.input.manager.setDefaultCursor(''); });
  }

  /** The one action: whatever the button says right now. */
  private use(): void {
    if (this.act !== 'here' || this.pause.paused || this.fish) return;
    const w = this.walk;
    if (w.mode === 'sit') { w.getUp(); return; }
    if (w.mode === 'fish') { this.lift(); return; }
    if (w.near) this.begin(w.near);
  }

  private begin(spot: CoveSpot): void {
    this.moved = true;
    if (spot === 'fish') { this.walk.cast(); audio.cast(); }
    else if (spot === 'hammock') this.walk.sit();
    else if (spot === 'cat') {
      audio.purr('tom');
      this.walk.facing = COVE.spots.cat >= this.walk.x ? 1 : -1;
      this.hearts.push({ x: COVE.spots.cat + 4, t: 0 }, { x: COVE.spots.cat - 5, t: -0.35 }, { x: COVE.spots.cat + 1, t: -0.7 });
    } else if (spot === 'photo') { this.walk.look(); this.act = 'look'; this.clock = 0; }
    else if (this.seen) this.home();
    else this.roll();
  }

  private lift(): void {
    if (!this.walk.reel()) { audio.splash(0.2); return; }
    const pool = SPECIES.filter((s) => s.tier <= 3), sp = pool[Math.floor(Math.random() * pool.length)];
    audio.splash(0.6);
    this.fish = { img: this.add.image(COVE.bobber.x, COVE.bobber.y, fishTexture(sp.id)).setDepth(9.5), t: 0, line: `${sp.name}. Back it goes.` };
  }

  // ---------- afterwards ----------
  private roll(): void { this.act = 'credits'; this.clock = 0; this.seen = true; }
  private stay(): void { if (this.act !== 'choice') return; audio.click(); this.ui.choice(false); this.ui.credits(null); this.act = 'here'; }
  private home(): void {
    if (this.act === 'leaving') return;
    this.act = 'leaving';
    audio.click();
    goTo(this, 'UpgradeShop');
  }

  // ---------- every frame ----------
  update(_t: number, ms: number): void {
    if (this.pause.paused) { this.chosen = false; this.held.clear(); this.skip.update(0); return; }
    const dt = Math.min(ms, 100) / 1000;
    this.t += dt;
    this.glint.update(dt);
    if (this.act === 'here') this.wander(dt);
    else if (this.act === 'look') this.lookOn(dt);
    else if (this.act === 'credits') {
      this.clock += dt;
      if (this.skip.update(dt)) this.clock = CREDITS_SEC;
      const k = Math.min(1, this.clock / CREDITS_SEC);
      this.ui.credits(k);
      if (k >= 1) { this.act = 'choice'; this.chosen = false; this.ui.choice(true); }
    }
    if (this.act !== 'credits') this.skip.update(dt);
    if (this.act === 'choice' && !this.chosen && !this.pressing.size) { this.chosen = true; this.ui.focusChoice(); }
    this.offer();
    this.place();
  }

  private wander(dt: number): void {
    if (this.fish) { this.showFish(dt); return; }
    const on = (...codes: string[]) => (codes.some((c) => this.held.has(c)) ? 1 : 0), dir = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA');
    if (dir) this.moved = true;
    const biting = this.walk.bite, reached = this.walk.step(dt, dir);
    if (!biting && this.walk.bite) audio.bubbles(2);
    if (reached) this.begin(reached);
  }

  /** Up out of the water, a moment in the light, and back in. */
  private showFish(dt: number): void {
    const f = this.fish!, { x, y } = COVE.bobber, show = LAZY_FISHING.show;
    f.t += dt;
    const up = smooth(f.t / 0.7), down = smooth((f.t - show + 0.6) / 0.6);
    f.img.setPosition(lerp(lerp(x, COVE.spots.fish - 12, up), x - 2, down), lerp(lerp(y, COVE.jetty.deck - 24, up), y + 6, down) - Math.sin(up * Math.PI) * 8);
    f.img.setAngle(down * -50);
    if (f.t < show) return;
    audio.splash(0.5);
    f.img.destroy();
    this.fish = null;
  }

  /** Lean in with the photo up, let it melt into the real thing, then lower it. */
  private lookOn(dt: number): void {
    this.clock += dt;
    const c = this.clock, melt = LOOK.lean + LOOK.hold, back = melt + LOOK.melt + LOOK.rest, end = back + LOOK.back, away = clamp01((c - back) / LOOK.back);
    this.lens(smooth(Math.min(clamp01(c / LOOK.lean), 1 - away)));
    this.ui.photo(Math.min(clamp01((c - 0.5) / (LOOK.lean - 0.5)), 1 - clamp01(away * 1.6)), clamp01((c - melt) / LOOK.melt));
    if (c < end) return;
    this.ui.photo(0, 0);
    this.lens(0);
    this.walk.mode = 'stand';
    this.act = 'here';
    if (!this.seen) this.roll();
  }
  /** The camera between the whole cove (0) and the view from the door (1). */
  private lens(k: number): void {
    const cam = this.cameras.main, w = lerp(GAME_WIDTH, PHOTO_VIEW.w, k);
    cam.setZoom((GAME_WIDTH * RENDER_ZOOM) / w).setScroll(lerp(0, PHOTO_VIEW.x, k), lerp(0, PHOTO_VIEW.y, k));
  }

  private offer(): void {
    const w = this.walk, here = this.act === 'here' && !this.fish;
    this.ui.offer(!here || w.mode === 'walk' ? null
      : w.mode === 'sit' ? COVE_LEAVE.sit
        : w.mode === 'fish' ? (w.bite ? COVE_LEAVE.fishOn : COVE_LEAVE.fishWait)
          : w.near ? COVE_ACTIONS[w.near] : null);
    this.ui.say(this.fish ? this.fish.line : here && !this.moved && this.t > 2.5 ? 'Arrow keys or a click to walk' : null);
  }

  /** Put everyone where the rules say they are. */
  private place(): void {
    const w = this.walk, lying = w.mode === 'sit', swing = lying ? Math.sin(this.t * 1.5) * 1.1 : 0;
    playAvatar(this.me, lying ? 'sit' : w.mode === 'walk' ? 'walk' : 'idle');
    this.me.setPosition(w.x + swing, lying ? COVE.hammock.y + COVE.hammock.sag + IN_HAMMOCK + 1 : Math.round(w.y * RENDER_ZOOM) / RENDER_ZOOM).setFlipX(w.facing < 0);
    this.slung.empty.setVisible(!lying); this.slung.back.setVisible(lying); this.slung.front.setVisible(lying);
    this.slung.back.x = this.slung.front.x = COVE.hammock.x0 + swing;

    const step = Math.floor(this.t * 12), fresh = step !== this.step;
    for (const p of this.hearts) p.t += fresh ? (step - this.step) / 12 : 0;
    if (!fresh) return;
    this.step = step;
    this.hearts = this.hearts.filter((p) => p.t < 1.3);
    const near = Math.abs(w.x - COVE.spots.cat) < 46 || this.hearts.length > 0, t = this.t, happy = this.hearts.length > 0;
    drawCat(this.catPen.clear(), buildCat(catLookOf(state)), { ...idle(t), body: near ? 'sit' : 'nap', eyes: happy ? 'happy' : !near || t % 4.3 < 0.16 ? 'shut' : 'open', blush: happy, look: near ? (w.x > COVE.spots.cat ? 1 : -1) : 0 }, COVE.spots.cat, COVE.cat.foot);
    const g = this.pen.clear();
    for (const p of this.hearts) if (p.t > 0) drawHeart(g, p.x, 200 - p.t * 12, 1 - p.t / 1.3);
    if (w.mode === 'fish' || this.fish) this.drawLine(g, t);
  }

  /** Your own rod off the end of the jetty, and the float on the water. */
  private drawLine(g: Phaser.GameObjects.Graphics, t: number): void {
    const hand = { x: this.me.x - 5, y: this.me.y - 11 }, tip = { x: hand.x - 17, y: hand.y - 20 + (this.walk.bite ? Math.sin(t * 9) : 0) }, color = ROD_COLORS[state.rodLevel - 1] ?? ROD_COLORS[0];
    for (let i = 0; i <= 44; i++) { const k = i / 44; g.fillStyle(i < 7 ? 0x4e3226 : color).fillRect(lerp(hand.x, tip.x, k), lerp(hand.y, tip.y, k) - Math.sin(k * Math.PI) * 1.5, k < 0.5 ? 1 : 0.5, 1); }
    const f = this.fish?.img, end = f ? { x: f.x, y: f.y - 3 } : { x: COVE.bobber.x, y: COVE.bobber.y + Math.sin(t * 1.8) * 0.8 + (this.walk.bite ? 1.5 + Math.sin(t * 8) : 0) };
    for (let i = 0; i <= 40; i++) { const k = i / 40; g.fillStyle(0xfff6e0, 0.8).fillRect(lerp(tip.x, end.x, k), lerp(tip.y, end.y, k) + Math.sin(k * Math.PI) * 2, 0.5, 1); }
    if (f) return;
    const wide = 4 + (this.walk.bite ? (t * 9) % 6 : (t * 2) % 3);
    g.fillStyle(0xf6fff4, 0.55).fillRect(end.x - wide, COVE.bobber.y + 1.5, wide * 2, 0.5);
    g.fillStyle(0xe0483a).fillRect(end.x - 1.5, end.y - 2.5, 3, 2).fillStyle(0xfffaf0).fillRect(end.x - 1.5, end.y - 0.5, 3, 1.5);
  }
}
