// The crossing: dusk, the cabin window, the stars, dawn. No words, nothing to do. One delta clock runs it
// (systems/Voyage.ts); the 3D set reads the same clock, and the cabin window is this scene's own picture in both.
// Holding for two seconds skips it. Quitting partway leaves the save at the Harbor, with the box still open.
import Phaser from 'phaser';
import { GAME_WIDTH, RENDER_ZOOM } from '../config/gameConfig';
import { attachBackdrop, backdropModule, captureArt, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { CrossingSet, CrossingState } from '../render3d/screens/crossing';
import { catLookOf } from '../systems/CatCare';
import { state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { voyageAt, type VoyageMoment } from '../systems/Voyage';
import { makeAvatar } from '../ui/avatarArt';
import { BoatView, boatDims, currentBoatLook } from '../ui/boatArt';
import { buildCat } from '../ui/cat/paintCat';
import { SkipHint } from '../ui/ending/holdSkip';
import { clamp01, lerp, smooth } from '../ui/paint/pixels';
import { type Light, PANE, paintAir, paintCabin, paintHanging, paintJeju, paintLandfall, paintStars, SEA_Y, SILL_Y, VH, VW } from '../ui/ending/voyageArt';
import { addHiResTexture } from '../ui/hires';
import { PauseMenu } from '../ui/PauseMenu';
import { light } from '../ui/screens/shine';
import { drawCat, idle } from '../ui/shop/catStyle';
import { onAction, setSteps } from '../ui/actions';
import { goTo } from '../ui/widgets';

const CROSSING_3D = backdropModule<CrossingState>(() => import('../render3d/Extras3D').then((m) => m.CrossingSet));

/** Where the boat rides on the 2D stage, and where the cabin window is built, well off to the side of it. */
const WATERLINE = 101, CABIN_X = 1000;
const LIGHTS: Light[] = ['dusk', 'night', 'dawn'];
type Img = Phaser.GameObjects.Image;

export class VoyageScene extends Phaser.Scene {
  /** Seconds since casting off. */
  clock = 0;
  private skip!: SkipHint;
  private pause!: PauseMenu;
  private set3d!: BackdropHandle<CrossingState, CrossingSet>;
  private veil!: Phaser.GameObjects.Rectangle;
  private airs: Record<string, Img[]> = {};
  private stars: Img[] = [];
  private jeju!: Img;
  private landfall!: Img;
  private shade!: Phaser.GameObjects.Rectangle;
  private glow!: Img;
  private boat!: BoatView;
  private deckCat!: Phaser.GameObjects.Graphics;
  private glints!: Phaser.GameObjects.Graphics;
  private outside!: Phaser.GameObjects.Container;
  private pendant!: Img;
  private sillCat!: Phaser.GameObjects.Graphics;
  private step = -1;
  private leaving = false;

  constructor() { super('Voyage'); }

  create(): void {
    this.clock = 0; this.step = -1; this.leaving = false; this.airs = {}; this.stars = [];
    const cam = this.cameras.main;
    cam.setOrigin(0, 0).setZoom((GAME_WIDTH / VW) * RENDER_ZOOM).setScroll(0, 0).setBackgroundColor(0x05060f);
    cam.fadeIn(250, 23, 20, 28);
    audio.setAmbient('sea');

    const art = captureArt(this, () => this.buildSea());
    this.buildCabin();
    this.veil = this.add.rectangle(0, 0, VW, VH, 0x05060f).setOrigin(0).setDepth(100).setScrollFactor(0);
    this.set3d = attachBackdrop<CrossingState, CrossingSet>(this, {
      module: CROSSING_3D,
      state: () => ({ boat: currentBoatLook(), avatar: state.avatar, cat: catLookOf(state) }),
      on3d: (on) => { showArt(this, art.objects, !on); cam.setBackgroundColor(on ? 'rgba(0,0,0,0)' : 0x05060f); },
    });
    // Pausing works as everywhere else, without a button sitting in the picture.
    this.pause = new PauseMenu(this, () => !this.leaving, document.createElement('div'));
    this.skip = new SkipHint(this, () => !this.pause.paused && !this.leaving);
    setSteps(this, () => (this.leaving ? null : 'far.crossing'));
    onAction(this, (e) => { if (e.id === 'pause' && e.down) this.pause.toggle(); });
    this.show(voyageAt(0));
  }

  private pic(key: string, paint: () => HTMLCanvasElement, x: number, y: number): Img {
    if (!this.textures.exists(key)) addHiResTexture(this, key, paint());
    return this.add.image(x, y, key).setOrigin(0);
  }
  private air(group: string, w: number, h: number, horizon: number, x: number, y: number): Img[] {
    return this.airs[group] = LIGHTS.map((l) => this.pic(`crossing-${group}-${l}`, () => paintAir(l, w, h, horizon), x, y));
  }

  private buildSea(): void {
    this.air('sea', VW, VH, SEA_Y, 0, 0);
    this.stars.push(this.pic('crossing-stars', () => paintStars(VW, SEA_Y - 2, 190), 0, 0));
    this.jeju = this.pic('crossing-jeju', paintJeju, 0, SEA_Y - 26);
    this.landfall = this.pic('crossing-landfall', paintLandfall, 0, SEA_Y - 63);
    this.glints = this.add.graphics();
    this.boat = new BoatView(this, VW / 2, WATERLINE, currentBoatLook()).setRodVisible(false);
    this.boat.attachRider(makeAvatar(this, 0, 0, { anim: 'sit' }));
    this.deckCat = this.add.graphics();
    this.boat.rig.addAt(this.deckCat, 2);
    // The night lies over the boat too, and the cabin light comes on inside it.
    this.shade = this.add.rectangle(0, 0, VW, VH, 0x0a0e34).setOrigin(0);
    this.glow = light(this, 0, 0, 30, 0xffb45a, 0, 0.7);
  }

  private buildCabin(): void {
    const { x, y, w, h } = PANE, pad = 10, low = 24;
    this.outside = this.add.container(CABIN_X, 0);
    this.outside.add(this.air('cabin', w + pad * 2, h + pad * 2, h + pad - low, x - pad, y - pad));
    const stars = this.pic('crossing-pane-stars', () => paintStars(w + pad * 2 + 60, h + pad - low - 2, 170), x - pad, y - pad);
    this.stars.push(stars); this.outside.add(stars);
    this.pic('crossing-cabin', paintCabin, CABIN_X, 0);
    this.sillCat = this.add.graphics().setPosition(CABIN_X + x + w - 17, SILL_Y - 2.5);
    this.pendant = this.pic('crossing-pendant', paintHanging, CABIN_X + VW / 2, y - 3).setOrigin(0.5, 0);
    light(this, CABIN_X + 20, 48, 90, 0xffa050, 0.22);
  }

  update(_t: number, ms: number): void {
    if (this.pause.paused) { this.skip.update(0); return; }
    const dt = Math.min(ms, 100) / 1000;
    if (this.leaving) return;
    this.clock += dt;
    const now = voyageAt(this.clock);
    this.show(now);
    if (this.skip.update(dt) || now.done) this.land();
  }

  private land(): void {
    this.leaving = true;
    goTo(this, 'Cove');
  }

  private show(m: VoyageMoment): void {
    const cabin = m.shot === 'window', t = this.clock;
    this.cameras.main.setScroll(cabin ? CABIN_X : 0, 0);
    this.veil.setAlpha(m.veil);
    const set = this.set3d.current;
    if (set) set.clock = this.clock;
    for (const [, night, dawn] of Object.values(this.airs)) { night.setAlpha(m.night); dawn.setAlpha(m.dawn); }
    const starry = clamp01((m.night - 0.4) / 0.5) * (1 - clamp01(m.dawn * 1.6));
    for (const s of this.stars) s.setAlpha(starry);

    if (cabin) {
      // The boat rolls: the sea tilts in the window one way and the chain swings the other.
      const roll = Math.sin(t * 0.9) * 0.022;
      this.outside.setPosition(CABIN_X + Math.sin(t * 0.7) * 1.5, Math.sin(t * 1.15) * 2.4);
      this.stars[1].x = PANE.x - 10 - m.k * 26;
      this.pendant.setRotation(-roll * 6 + Math.sin(t * 2.1) * 0.035);
    } else {
      this.jeju.setVisible(m.shot === 'leaving').setPosition(-4 - m.k * 34, SEA_Y - 26 + m.k * 5).setAlpha(1 - m.k * 0.35);
      this.landfall.setVisible(m.shot === 'dawn').setPosition(66 - m.k * 24, SEA_Y - 63).setAlpha(smooth(m.k * 1.6));
      const drift = m.shot === 'leaving' ? lerp(96, 126, smooth(m.k)) : m.shot === 'night' ? lerp(112, 124, m.k) : lerp(78, 104, smooth(m.k));
      this.boat.x = Math.round(drift * 2) / 2;
      this.shade.setAlpha(m.night * (1 - m.dawn) * 0.42);
      const w = boatDims(this.boat.look.level).w;
      this.glow.setPosition(this.boat.x - w * 0.28, WATERLINE - 20 + this.boat.bobY).setAlpha(m.night * (1 - m.dawn * 0.8) * 0.6);
    }
    const step = Math.floor(t * 12);
    if (step === this.step) return;
    this.step = step;
    const cat = buildCat(catLookOf(state));
    this.sillCat.clear(); this.deckCat.clear();
    if (cabin) drawCat(this.sillCat, cat, { ...idle(t), body: 'sit', eyes: t % 5.3 < 0.16 ? 'shut' : 'open', look: -1, back: false }, 0, 0);
    else {
      const seat = this.boat.anchors.seat;
      drawCat(this.deckCat, cat, { ...idle(t), body: 'sit', eyes: t % 4.7 < 0.16 ? 'shut' : 'open', look: 1 }, seat.x - 21, seat.y);
      this.ripple(m, step);
    }
  }

  /** Short dashes sliding aft, with starlight or sun caught on some of them. */
  private ripple(m: VoyageMoment, step: number): void {
    const g = this.glints.clear(), color = m.dawn > 0.3 ? 0xffeab8 : m.night > 0.5 ? 0xaebcf4 : 0xffc890;
    for (let i = 0; i < 46; i++) {
      const d = ((i * 0.618) % 1) ** 1.3, y = SEA_Y + 2 + Math.round(d * (VH - SEA_Y - 4)), speed = 4 + d * 20, x = ((((i * 53 - (step / 12) * speed) % 270) + 270) % 270) - 20;
      g.fillStyle(color, 0.16 + 0.3 * Math.max(0, Math.sin(step * 0.31 + i * 2.1))).fillRect(Math.round(x * 2) / 2, y, 3 + d * 9, 0.5 + Math.round(d * 2) / 4);
    }
  }
}
