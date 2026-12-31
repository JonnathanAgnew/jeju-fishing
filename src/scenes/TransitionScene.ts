// Day/night transition vignettes (~2.5 s, skippable with click, Space or Enter).
//   morning: sunrise harbor. The avatar walks the dock past the cat, hops into the boat, and heads out to sea. On a
//            gift morning the cat's present opens first.
//   evening: sunset beach. The boat runs ashore, the avatar walks to tonight's location (the Beach Grill, the
//            Food Truck parked on the sand, or the Pier Sunset Restaurant) and its lights come on.
// In 3D the same story plays on a real set (DawnSet, ShoreSet) that reads this scene's clock.
// The 2D world is a 240x135 stage drawn at camera zoom 2 (chunky pixels, a big readable avatar);
// the glass caption card lives on a second UI camera (zoom RENDER_ZOOM, like every other scene). All motion runs off one delta-driven clock.
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, GLASS, PALETTE, RENDER_ZOOM } from '../config/gameConfig';
import { attachBackdrop, backdropModule, type BackdropHandle } from '../render3d/backdrop';
import { getGraphicsMode } from '../render3d/graphicsMode';
import type { DawnSet, ShoreSet } from '../render3d/ScreenBackdrops3D';
import type { DawnState } from '../render3d/screens/dawn';
import type { ShoreState } from '../render3d/screens/shore';
import type { NightLocation } from '../config/truckData';
import { state } from '../state/GameState';
import { hangPierLights } from '../ui/pierLights';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { catLookOf, collarOn, leansOnYou, morningGift, takeGift } from '../systems/CatCare';
import { makeAvatar, playAvatar } from '../ui/avatarArt';
import { BoatView, boatDims, currentBoatLook } from '../ui/boatArt';
import { fisherClock, giftLine, giftOpen, type Morning, morningLength, paintMorning, WALK } from '../ui/cat/morningCat';
import { frostBehind, light, Shimmer, uiFont, warmCard } from '../ui/screens/shine';
import { asHud } from '../ui/hud';
import { device, onAction, setSteps } from '../ui/actions';
import { onPrompts, promptWord } from '../ui/dom/prompts';
import { goTo, text } from '../ui/widgets';
import {
  DECK_Y, DOCK_END, DOCK_X, EVENING_PAN, HZ, PAN, SKY_W, STALL, SUSHI_DECK_Y, SUSHI_HOUSE, SUSHI_LANTERNS, SUSHI_ROOMS, SUSHI_STAND_X, VH, VW, WATER, ensureVignetteArt, shoreX,
} from '../ui/vignette/vignetteArt';
import { PARKED, parkTribute, parkTruck } from '../ui/vignette/parkedTruck';

const DAWN_3D = backdropModule<DawnState>(() => import('../render3d/ScreenBackdrops3D').then((m) => m.DawnSet));
const DUSK_3D = backdropModule<ShoreState>(() => import('../render3d/ScreenBackdrops3D').then((m) => m.ShoreSet));
/** A set that isn't ready this soon (ms) sits the vignette out, so the picture never changes mid-story. */
const READY_MS = 150;

export interface TransitionData { kind: 'morning' | 'evening'; next: string; nextData?: object; }

const SUNRISE_X = 150; // sun comes up in the gap west of Seongsan Ilchulbong
const EVENING_SEC = 2.6; // before the scene hands over
const UI_Y = 4000; // UI objects live far below the stage, where only the UI camera looks
const SCRIM = 46; // height of the soft navy fade behind the caption
const CARD_H = 30;
const FADE = { r: 23, g: 20, b: 28 }; // matches goTo()

const OPENS: Record<NightLocation, string> = { grill: 'The Beach Grill opens', truck: 'The Food Truck opens', sushi: 'The Pier Sunset opens' };

interface Point { x: number; y: number; }
interface Particle { obj: Phaser.GameObjects.Image; vx: number; vy: number; age: number; life: number; a0: number; grow: number; }

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

export class TransitionScene extends Phaser.Scene {
  private data0: TransitionData = { kind: 'morning', next: 'Fishing' };
  private t = 0;
  private leaving = false;
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private progress!: Phaser.GameObjects.Rectangle;
  private trackW = 100;
  private particles: Particle[] = [];
  private wakeClock = 0;
  private boat!: BoatView;
  private boatW = 56;
  private boatX0 = 0;
  private walker: Phaser.GameObjects.Sprite | null = null;
  private rider: Phaser.GameObjects.Sprite | null = null;
  private phase = 0; // story beat reached, so one-off events fire exactly once
  private glints: { img: Phaser.GameObjects.Image; phase: number; speed: number }[] = [];
  private streaks: Phaser.GameObjects.Image[] = [];
  private glintScale = 1;
  // morning
  private sun!: Phaser.GameObjects.Image;
  private gulls: { img: Phaser.GameObjects.Image; vx: number; flap: number }[] = [];
  private hopFrom = { x: 0, y: 0 };
  private dawn!: Morning;
  private catArt: Phaser.GameObjects.Graphics | null = null;
  private present: Phaser.GameObjects.Container | null = null;
  // evening
  private duskLayers: Phaser.GameObjects.Image[] = [];
  private shade!: Phaser.GameObjects.Rectangle;
  private foam!: Phaser.GameObjects.Graphics;
  /** String lights or lanterns, each switched on at its own moment. */
  private bulbs: { show(on: boolean): void; at: number }[] = [];
  /** Light that warms up once the bulbs are on: alpha = heat x peak, flickering like coals where asked. */
  private glows: { img: Phaser.GameObjects.Image; peak: number; flicker: boolean }[] = [];
  private smokeClock = 0;
  /** Where the avatar walks to, and where smoke or steam rises from, at tonight's location. */
  private stand: Point = { x: 0, y: 0 };
  private smoke = { x: 0, y: 0, tint: 0, alpha: 0 };
  private set3d: BackdropHandle<never, DawnSet | ShoreSet> | null = null;
  private frost: { show(on: boolean): void } | null = null;
  private shimmer: Shimmer | null = null;
  private sunGlow: Phaser.GameObjects.Image | null = null;

  constructor() { super('Transition'); }

  init(data: TransitionData): void {
    this.data0 = { kind: data?.kind === 'evening' ? 'evening' : 'morning', next: data?.next ?? 'Fishing', nextData: data?.nextData };
  }

  create(): void {
    this.t = 0; this.glintScale = 1; this.leaving = false; this.phase = 0; this.wakeClock = 0; this.smokeClock = 0;
    this.particles = []; this.glints = []; this.streaks = []; this.gulls = [];
    this.duskLayers = []; this.bulbs = []; this.glows = [];
    this.catArt = null; this.present = null;
    this.walker = null; this.rider = null; this.set3d = null; this.shimmer = null; this.sunGlow = null;

    const kind = this.data0.kind;
    if (kind === 'morning') this.wakeCat();
    ensureVignetteArt(this, kind);

    const cam = this.cameras.main;
    cam.setOrigin(0, 0).setZoom((GAME_WIDTH / VW) * RENDER_ZOOM).setScroll(0, 0).setBackgroundColor(PALETTE.basaltDark);
    this.uiCam = this.cameras.add(0, 0, GAME_WIDTH * RENDER_ZOOM, GAME_HEIGHT * RENDER_ZOOM).setOrigin(0, 0).setZoom(RENDER_ZOOM).setScroll(0, UI_Y);
    cam.fadeIn(240, FADE.r, FADE.g, FADE.b);
    this.uiCam.fadeIn(240, FADE.r, FADE.g, FADE.b);

    if (kind === 'morning') this.buildMorning(); else this.buildEvening();
    this.buildUi();
    this.attach3d();

    // Skip: any click, Space or Enter (ignoring the first instant so the press that opened us can't).
    this.input.on('pointerdown', () => this.skip());
    setSteps(this, () => (this.leaving ? null : 'transition.play'));
    onAction(this, (e) => { if (e.down) this.skip(); });
  }

  // ------------------------------------------------------------------ shared

  private attach3d(): void {
    if (getGraphicsMode() !== '3d') return;
    const morning = this.data0.kind === 'morning', set = morning ? DAWN_3D : DUSK_3D;
    // Never setVisible(false) here: an invisible camera stops its fades too, and goTo() waits for one.
    const on3d = (on: boolean) => {
      this.cameras.main.setAlpha(on ? 0 : 1).setBackgroundColor(on ? 'rgba(0,0,0,0)' : PALETTE.basaltDark);
      this.frost?.show(on);
    };
    const mount = () => {
      const look = { boat: currentBoatLook(), avatar: state.avatar, lanterns: state.keepsakes.lanterns };
      this.set3d = (morning
        ? attachBackdrop<DawnState, DawnSet>(this, { module: DAWN_3D, state: () => ({ ...look, morning: this.dawn }), on3d })
        : attachBackdrop<ShoreState, ShoreSet>(this, { module: DUSK_3D, state: () => ({ ...look, mode: 'evening', location: this.location, cat: catLookOf(state), truck: state.truckLook }), on3d })) as unknown as typeof this.set3d;
    };
    if (set.get()) { mount(); return; } // fetched while the title was up
    let late = false;
    setTimeout(() => { late = true; }, READY_MS);
    void set.load().then(() => { if (!late && this.sys.isActive() && !this.leaving) mount(); }).catch(() => { /* 2D tells the story */ });
  }

  private buildUi(): void {
    const kind = this.data0.kind;
    const y0 = UI_Y;
    // Soft navy scrim at the foot of the frame so the glass caption reads over bright water.
    const scrim = asHud(this.add.graphics());
    for (let i = 0; i < SCRIM; i++) {
      scrim.fillStyle(GLASS.navy, 0.42 * ((i + 1) / SCRIM) ** 1.6).fillRect(0, y0 + GAME_HEIGHT - SCRIM + i, GAME_WIDTH, 1);
    }

    // Caption: a frosted ice glass card, the day or night number large, with a progress track that
    // fills while the vignette plays so the wait reads as finite.
    const title = kind === 'morning' ? `Day ${state.day}` : `Night ${state.day}`;
    const sub = kind === 'morning' ? 'Heading out at sunrise' : OPENS[this.location];
    const cardY = y0 + GAME_HEIGHT - 8 - CARD_H;
    const t = uiFont(text(this, 20, cardY + 12, title, { scale: 2, origin: [0, 0.5], color: 0xfff0da }), true);
    const st = uiFont(text(this, 20 + t.width + 8, cardY + 13, sub, { scale: 1.05, origin: [0, 0.5], color: 0xf4e2cc }));
    const cardW = Math.round(20 + t.width + 8 + st.width + 14 - 8);
    warmCard(this, 8, cardY, cardW, CARD_H, 11, 'rgba(22,20,40,0.62)').setDepth(-1);
    this.trackW = cardW - 24;
    asHud(this.add.graphics().fillStyle(0xfff0da, 0.2).fillRoundedRect(20, cardY + CARD_H - 6, this.trackW, 1.5, 0.75));
    this.progress = asHud(this.add.rectangle(20, cardY + CARD_H - 6, 0, 1.5, kind === 'morning' ? 0xffd27a : 0xff9a4a).setOrigin(0));

    // Skip hint: a small navy glass pill, bottom right.
    const skip = uiFont(text(this, 0, 0, 'Click or Space to skip', { origin: [0.5, 0.5], color: 0xf4e2cc, scale: 0.9 }));
    const pw = Math.round(skip.width + 18), ph = 15, px = GAME_WIDTH - 8 - pw, py = y0 + GAME_HEIGHT - 8 - ph;
    warmCard(this, px, py, pw, ph, ph / 2, 'rgba(22,20,40,0.62)').setDepth(-1);
    this.frost = frostBehind(this, [[8, cardY - y0, cardW, CARD_H, 11], [px, py - y0, pw, ph, ph / 2]]);
    if (kind === 'morning' && this.dawn.gift) {
      // What the cat brought, on its own pill above the caption once it's open.
      const line = uiFont(text(this, 0, 0, giftLine(this.dawn.gift), { origin: [0, 0.5], color: 0xffe2a0, scale: 1.05 })), w = Math.round(line.width + 20), h = 17;
      const card = warmCard(this, 8, cardY - h - 5, w, h, h / 2, 'rgba(22,20,40,0.72)');
      line.setPosition(18, cardY - h / 2 - 5);
      this.present = this.add.container(0, 0, [card, line]).setAlpha(0);
    }
    skip.setPosition(px + pw / 2 + 1, py + ph / 2);
    onPrompts(this, () => skip.setText(device.now === 'pad' ? `${promptWord('transition.play/skip')} to skip` : 'Click or Space to skip'));
  }

  /** The gift is his to give as the scene opens and is saved at once, so skipping or closing can't lose it or double it. */
  private wakeCat(): void {
    morningGift(state);
    const gift = takeGift(state);
    this.dawn = { gift, lean: leansOnYou(state), look: catLookOf(state), collar: collarOn(state) };
    SaveSystem.save();
  }

  private get length(): number { return this.data0.kind === 'morning' ? morningLength(this.dawn.gift) : EVENING_SEC; }

  private get location(): NightLocation { return this.data0.next === 'FoodTruck' ? 'truck' : this.data0.next === 'Sushi' ? 'sushi' : 'grill'; }

  private skip(): void {
    if (this.t < 0.15) return;
    this.finish();
  }

  private finish(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.uiCam.fadeOut(220, FADE.r, FADE.g, FADE.b);
    goTo(this, this.data0.next, this.data0.nextData);
  }

  update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs, 50) / 1000; // clamp so a background-tab hitch doesn't teleport things
    this.t += dt;
    const len = this.length;
    this.progress.width = this.trackW * clamp01(this.t / len);
    if (this.present && giftOpen(this.t)) {
      if (!this.present.alpha) audio.coin();
      this.present.setAlpha(Math.min(1, this.present.alpha + dt * 6 + 0.01));
    }

    const set = this.set3d?.current;
    if (set) { set.clock = this.t; if (this.t >= len) this.finish(); return; }

    this.shimmer?.update(dt);
    for (const g of this.glints) {
      g.phase += dt * g.speed;
      const s = Math.sin(g.phase);
      g.img.setAlpha(s > 0.4 ? ((s - 0.4) / 0.6) * this.glintScale : 0);
    }
    for (const s of this.streaks) {
      s.x -= dt * (3 + (s.y - WATER) * 0.15);
      if (s.x < -20) s.x += VW + PAN + 40;
    }

    if (this.data0.kind === 'morning') this.updateMorning(dt); else this.updateEvening(dt);
    this.updateParticles(dt);
    if (this.t >= len) this.finish();
  }

  private spawn(key: string, x: number, y: number, o: { vx?: number; vy?: number; life: number; tint?: number; alpha?: number; w?: number; h?: number; depth: number; grow?: number; add?: boolean }): void {
    const obj = this.add.image(Math.round(x), Math.round(y), key).setDepth(o.depth).setAlpha(o.alpha ?? 1);
    if (o.tint !== undefined) obj.setTint(o.tint);
    if (o.w || o.h) obj.setDisplaySize(o.w ?? 1, o.h ?? 1);
    if (o.add) obj.setBlendMode(Phaser.BlendModes.ADD);
    this.particles.push({ obj, vx: o.vx ?? 0, vy: o.vy ?? 0, age: 0, life: o.life, a0: o.alpha ?? 1, grow: o.grow ?? 0 });
  }

  private updateParticles(dt: number): void {
    this.particles = this.particles.filter((p) => {
      p.age += dt;
      if (p.age >= p.life) { p.obj.destroy(); return false; }
      p.obj.x += p.vx * dt;
      p.obj.y += p.vy * dt;
      if (p.grow) p.obj.setScale(p.obj.scaleX + p.grow * dt);
      p.obj.setAlpha(p.a0 * (1 - p.age / p.life));
      return true;
    });
  }

  /** Foam trail behind a moving boat: two rows that spread into a V and fade. */
  private wake(dt: number, speed: number): void {
    if (speed < 8) return;
    this.wakeClock += dt;
    const every = Phaser.Math.Clamp(1.2 / speed, 0.02, 0.08);
    while (this.wakeClock >= every) {
      this.wakeClock -= every;
      const sx = this.boat.x - this.boatW / 2 + 2;
      for (const side of [-1, 1]) {
        this.spawn('px', sx + Phaser.Math.Between(-2, 1), WATER + (side > 0 ? 1 : 0), {
          vx: -speed * 0.08, vy: side * 3, life: 0.7, tint: PALETTE.foam, alpha: 0.85, w: Phaser.Math.Between(2, 4), h: 1, depth: 19,
        });
      }
      if (Math.random() < 0.4) this.spawn('px', sx - 2, WATER - 1, { vx: -speed * 0.2, vy: -6, life: 0.35, tint: 0xffffff, alpha: 0.9, w: 1, h: 1, depth: 21 });
    }
  }

  private splash(x: number, y: number): void {
    for (let i = 0; i < 8; i++) {
      this.spawn('droplet', x + Phaser.Math.Between(-6, 6), y, {
        vx: Phaser.Math.Between(-18, 18), vy: Phaser.Math.Between(-26, -10), life: 0.45, alpha: 0.9, depth: 26,
      });
    }
  }

  private addGlints(cx: number, depth: number, sf: number): void {
    for (let i = 0; i < 16; i++) {
      const dy = 2 + Math.pow(Math.random(), 0.8) * (VH - HZ - 6);
      const spread = 4 + dy * 0.6;
      const img = this.add.image(Math.round(cx + Phaser.Math.FloatBetween(-spread, spread)), Math.round(HZ + dy), 'vig-glint')
        .setDepth(depth).setScrollFactor(sf, 1).setAlpha(0);
      this.glints.push({ img, phase: Math.random() * Math.PI * 2, speed: 3 + Math.random() * 4 });
    }
  }

  /** Glow around the low sun and its broken path on the water. */
  private addSunlight(x: number, glow: number, swell: number, sf: number): void {
    this.sunGlow = light(this, x, HZ, 64, glow, 0.5).setDepth(1.5).setScrollFactor(sf, 1);
    this.shimmer = new Shimmer(this, { x, top: HZ, bottom: VH, color: 0xffe8b0, swell, k: 0.6, width: SKY_W });
    this.shimmer.g.setDepth(4).setScrollFactor(sf, 1);
  }

  private addStreaks(color: number, alpha: number): void {
    for (let i = 0; i < 9; i++) {
      const y = WATER + 4 + Math.round(Math.random() * (VH - WATER - 8));
      const w = 4 + Math.round((y - WATER) * 0.35 + Math.random() * 6);
      this.streaks.push(this.add.image(Math.round(Math.random() * (VW + PAN)), y, 'px').setOrigin(0, 0.5)
        .setDisplaySize(w, 1).setTint(color).setAlpha(alpha).setDepth(5));
    }
  }

  // ------------------------------------------------------------------ morning

  private buildMorning(): void {
    const sf = 0.1; // far layers barely move when the camera pans after the boat
    this.add.image(0, 0, 'vig-dawn-sky').setOrigin(0).setScrollFactor(sf, 1).setDepth(0);
    this.sun = this.add.image(SUNRISE_X, HZ + 8, 'vig-dawn-sun').setScrollFactor(sf, 1).setDepth(1);
    this.add.image(0, HZ + 1, 'vig-dawn-peaks').setOrigin(0, 1).setScrollFactor(0.15, 1).setDepth(2);
    this.add.image(0, HZ, 'vig-dawn-sea').setOrigin(0).setScrollFactor(sf, 1).setDepth(3);
    this.addGlints(SUNRISE_X, 4, sf);
    this.addStreaks(0xbfeaf0, 0.35);
    this.addSunlight(SUNRISE_X, 0xffb868, 0xbfeaf0, sf);
    for (let i = 0; i < 2; i++) {
      const img = this.add.image(-10 - i * 22, 22 + i * 9, 'vig-gull-0').setDepth(6).setScrollFactor(0.5, 1);
      this.gulls.push({ img, vx: 22 + i * 5, flap: i * 0.1 });
    }
    hangPierLights(this, [{ from: [DOCK_X - 6, DECK_Y - 40], to: [DOCK_END - 12, DECK_Y - 38], count: 6, sag: 7 }], [[DOCK_END - 12, DECK_Y - 40, DECK_Y + 2]], 9);
    this.add.image(DOCK_X, DECK_Y - 16, 'vig-dock').setOrigin(0).setDepth(10);

    const look = undefined; // BoatView defaults to the player's current boat look
    this.boatW = boatDims(state.boatLevel).w;
    this.boatX0 = Math.round(DOCK_END + this.boatW / 2 + 1);
    this.boat = new BoatView(this, this.boatX0, WATER, look).setDepth(20);
    this.walker = makeAvatar(this, WALK.x0, DECK_Y, { anim: this.dawn.gift ? 'idle' : 'walk' }).setDepth(25);
    this.catArt = this.add.graphics().setDepth(26);
  }

  private updateMorning(dt: number): void {
    const now = this.t, t = fisherClock(this.dawn.gift, now);
    const WALK_END = WALK.sec, HOP_END = 1.12, DEPART = 1.22;
    this.sun.y = Math.round(HZ + 8 - 20 * easeOut(clamp01(now / 2.4)));
    this.sunGlow?.setY(this.sun.y).setAlpha(0.45 + 0.3 * clamp01(now / 1.6));
    for (const g of this.gulls) {
      g.img.x += g.vx * dt;
      g.img.y += Math.sin((now + g.flap) * 3) * 2 * dt;
      g.img.setTexture(Math.floor((now + g.flap) / 0.16) % 2 ? 'vig-gull-1' : 'vig-gull-0');
    }

    paintMorning(this.catArt!.clear(), this.dawn, now, lerp(WALK.x0, WALK.x1, seg(t, 0, WALK_END)), DECK_Y);
    // Beat 1: walk the dock.
    if (this.phase === 0 && this.walker) {
      this.walker.x = Math.round(lerp(WALK.x0, WALK.x1, seg(t, 0, WALK_END)));
      if (t > 0 && t - dt <= 0 && this.dawn.gift) playAvatar(this.walker, 'walk');
      if (t >= WALK_END) {
        this.phase = 1;
        this.hopFrom = { x: this.walker.x, y: DECK_Y };
        playAvatar(this.walker, 'idle');
      }
    }
    // Beat 2: hop down into the boat, landing on its seat.
    if (this.phase === 1 && this.walker) {
      const p = seg(t, WALK_END, HOP_END);
      const seat = this.boat.anchors.seat;
      const tx = this.boat.x + seat.x, ty = this.boat.y + seat.y;
      this.walker.x = Math.round(lerp(this.hopFrom.x, tx, p));
      this.walker.y = Math.round(lerp(this.hopFrom.y, ty, p) - Math.sin(p * Math.PI) * 9);
      if (p >= 1) {
        this.phase = 2;
        this.walker.destroy();
        this.walker = null;
        this.rider = makeAvatar(this, 0, 0, { anim: 'sit' });
        this.boat.attachRider(this.rider);
        this.splash(tx, WATER);
      }
    }
    // Beat 3: cast off. The boat accelerates right; the camera drifts after it.
    if (t >= DEPART) {
      const d = t - DEPART;
      const accel = 240;
      this.boat.x = Math.round(this.boatX0 + 0.5 * accel * d * d);
      this.wake(dt, accel * d);
      this.cameras.main.scrollX = Math.round(PAN * easeInOut(clamp01(d / 1.3)));
    }
  }

  // ------------------------------------------------------------------ evening

  private buildEvening(): void {
    const sf = 0.2; // the sky and the sea barely move as the camera pans toward the pier
    this.add.image(0, 0, 'vig-sunset-sky').setOrigin(0).setScrollFactor(sf, 1).setDepth(0);
    const duskSky = this.add.image(0, 0, 'vig-dusk-sky').setOrigin(0).setScrollFactor(sf, 1).setDepth(0.5).setAlpha(0);
    this.sun = this.add.image(50, HZ - 8, 'vig-sunset-sun').setScrollFactor(sf, 1).setDepth(1);
    this.add.image(0, HZ + 1, 'vig-dusk-peaks').setOrigin(0, 1).setScrollFactor(sf, 1).setDepth(2);
    this.add.image(0, HZ, 'vig-sunset-sea').setOrigin(0).setScrollFactor(sf, 1).setDepth(3);
    const duskSea = this.add.image(0, HZ, 'vig-dusk-sea').setOrigin(0).setScrollFactor(sf, 1).setDepth(3.5).setAlpha(0);
    this.duskLayers = [duskSky, duskSea];
    this.addGlints(50, 4, sf);
    this.addStreaks(0xffb880, 0.3);
    this.addSunlight(50, 0xff8a50, 0xffc8a0, sf);

    this.add.image(0, HZ, 'vig-beach').setOrigin(0).setDepth(10);
    this.foam = this.add.graphics().setDepth(11);
    ({ grill: () => this.buildStall(), truck: () => this.buildTruck(), sushi: () => this.buildSushi() })[this.location]();

    // Night falls over the foreground too; the lamps and glow sit above this shade.
    this.shade = this.add.rectangle(0, 0, VW + EVENING_PAN[this.location], VH, PALETTE.indigo).setOrigin(0).setAlpha(0).setDepth(40);

    this.boatW = boatDims(state.boatLevel).w;
    this.boatX0 = -this.boatW;
    this.boat = new BoatView(this, this.boatX0, WATER).setDepth(20);
    this.rider = makeAvatar(this, 0, 0, { anim: 'sit' });
    this.boat.attachRider(this.rider);
  }

  private buildStall(): void {
    this.add.image(STALL.x, STALL.y, 'vig-stall').setOrigin(0, 1).setDepth(12);
    // Fish emblem on the roof board.
    if (this.textures.exists('fish-1')) this.add.image(STALL.x + STALL.w / 2, STALL.y - STALL.h + 2, 'fish-1').setOrigin(0.5, 1).setDepth(12);
    this.add.image(209, 113, 'vig-grill').setOrigin(0.5, 1).setDepth(14);

    // String lights: a sagging wire between the awning posts, bulbs dark until the grill opens.
    this.stringLights({ x: STALL.x + 2, y: STALL.y - STALL.h + 13 }, { x: STALL.x + STALL.w - 3, y: STALL.y - STALL.h + 13 }, 6);
    // Coal glow on the grill and a warm pool of light on the sand.
    this.glows = [
      { img: this.add.image(208, 101, 'vig-glow').setTint(PALETTE.tangerine).setScale(0.7), peak: 0.8, flicker: true },
      { img: this.add.image(204, 116, 'vig-glow').setTint(0xffa040).setScale(2.6, 1.1), peak: 0.28, flicker: true },
    ];
    this.glows.forEach((g) => g.img.setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(41));
    this.stand = { x: 186, y: 113 };
    this.smoke = { x: 206, y: 100, tint: 0xc8bccc, alpha: 0.55 };
  }

  /** The Food Truck parked on the sand: the serving window lights up under string lights, steam from the roof vent. */
  private buildTruck(): void {
    const truck = parkTruck(this, state.truckLook), win = truck.window;
    this.stringLights(...truck.hem, 3);
    // The lit window sits above the night shade, like the bulbs, so it reads as a light source.
    const lit = truck.lit.setAlpha(0).setDepth(41);
    const pool = this.add.image(win.x, PARKED.y + 4, 'vig-glow').setTint(0xffc060).setScale(2.9, 0.9)
      .setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(41);
    const spill = this.add.image(win.x, win.y, 'vig-glow').setTint(0xffd080).setScale(1.8, 0.8)
      .setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(41);
    this.glows = [{ img: lit, peak: 1, flicker: false }, { img: spill, peak: 0.35, flicker: true }, { img: pool, peak: 0.3, flicker: true }];
    // At the back step, clear of the window, so its light stays in view.
    this.stand = { x: PARKED.x + 3, y: PARKED.y + 1 };
    this.smoke = { ...truck.vent, tint: 0xf0eef4, alpha: 0.5 };
  }

  /** The Pier Sunset Restaurant: paper lanterns under the eaves light one by one, then the rooms behind the noren. */
  private buildSushi(): void {
    const { x, y, h } = SUSHI_HOUSE, top = y - h;
    this.add.image(x, y, 'vig-sushi-house').setOrigin(0, 1).setDepth(12);
    this.add.image(VW, y, 'vig-boardwalk').setOrigin(0, 1).setDepth(11.5);
    parkTribute(this, state.truckLook);
    const glow = (key: string, gx: number, gy: number) => this.add.image(gx, gy, key)
      .setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(41);
    SUSHI_LANTERNS.forEach((l, i) => {
      const lx = x + l.x, ly = top + l.y;
      this.add.image(lx, ly, 'vig-lantern-off').setOrigin(0.5, 0).setDepth(13);
      const lit = this.add.image(lx, ly, 'vig-lantern-on').setOrigin(0.5, 0).setDepth(43).setAlpha(0), halo = glow('vig-lantern-glow', lx, ly + 4);
      this.bulbs.push({ show: (on) => { lit.setAlpha(on ? 1 : 0); halo.setAlpha(on ? 0.6 : 0); }, at: 1.86 + i * 0.12 });
    });
    const middle = x + SUSHI_ROOMS.x + SUSHI_ROOMS.w / 2;
    // Above the night shade, like the lanterns, so the windows read as light sources.
    const rooms = this.add.image(x + SUSHI_ROOMS.x, top + SUSHI_ROOMS.y, 'vig-sushi-rooms').setOrigin(0).setAlpha(0).setDepth(42);
    this.glows = [{ img: rooms, peak: 1, flicker: false }, { img: glow('vig-sushi-pool', Math.round(middle), top + SUSHI_DECK_Y + 2), peak: 0.5, flicker: false }];
    this.stand = { x: x + SUSHI_STAND_X, y: top + SUSHI_DECK_Y + 1 };
    this.smoke = { x: x + 52, y: top + 2, tint: 0xf0eef4, alpha: 0.28 };
  }

  /** A sagging wire from p0 to p1 with eight bulbs, dark until the location opens. */
  private stringLights(p0: Point, p1: Point, sagPx: number): void {
    const wire = this.add.graphics().setDepth(42);
    const sag = (u: number) => ({ x: lerp(p0.x, p1.x, u), y: lerp(p0.y, p1.y, u) + Math.sin(u * Math.PI) * sagPx });
    wire.fillStyle(0x141020);
    for (let i = 0; i <= 60; i++) { const q = sag(i / 60); wire.fillRect(Math.round(q.x), Math.round(q.y), 1, 1); }
    const colors = [PALETTE.canola, PALETTE.tangerine, PALETTE.foam, PALETTE.turquoise];
    const N = 8;
    for (let i = 0; i < N; i++) {
      const q = sag((i + 0.5) / N);
      const color = colors[i % colors.length];
      const halo = this.add.image(Math.round(q.x), Math.round(q.y) + 2, 'vig-glow').setTint(color).setScale(0.36)
        .setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(41);
      const dot = this.add.rectangle(Math.round(q.x), Math.round(q.y) + 1, 2, 2, 0x4a4352).setOrigin(0.5, 0).setDepth(43);
      // Bulbs flick on left to right; the fifth one stutters before catching.
      this.bulbs.push({
        show: (on) => { dot.setFillStyle(on ? color : 0x4a4352); halo.setAlpha(on ? 0.45 : 0); },
        at: 1.9 + i * 0.055 + (i === 4 ? 0.12 : 0),
      });
    }
  }

  private updateEvening(dt: number): void {
    const t = this.t;
    const ARRIVE = 1.0, HOP_END = 1.28, WALK_END = 1.85;
    const night = easeInOut(clamp01(t / 2.5));
    this.duskLayers.forEach((l) => l.setAlpha(night * 0.92));
    this.glintScale = 1 - night * 0.8;
    this.shade.setAlpha(night * 0.38);
    this.sun.y = Math.round(HZ - 8 + 20 * clamp01(t / 2.2));
    this.sun.setAlpha(1 - night * 0.4);
    this.sunGlow?.setY(this.sun.y).setAlpha(0.7 * (1 - night));
    this.shimmer?.g.setAlpha(1 - night * 0.7);
    this.cameras.main.scrollX = Math.round(EVENING_PAN[this.location] * easeInOut(seg(t, 0.95, 2.05)));

    // Waves wash up and down the sand.
    const wash = (Math.sin(t * 3.2) + 1) * 1.6;
    this.foam.clear();
    for (let y = 85; y < VH; y++) {
      const x = Math.round(shoreX(y) - wash - (y % 3 === 0 ? 1 : 0));
      this.foam.fillStyle(PALETTE.foam, 0.85).fillRect(x, y, 2, 1);
      if (y % 2 === 0) this.foam.fillStyle(0xbfeaf0, 0.5).fillRect(x - 3, y, 1, 1);
    }

    // Beat 1: run in toward the beach and ease to a stop at the water's edge.
    const stopX = Math.round(shoreX(WATER) - this.boatW / 2 + 2);
    if (this.phase === 0) {
      const p = seg(t, 0, ARRIVE);
      const prev = this.boat.x;
      this.boat.x = Math.round(lerp(this.boatX0, stopX, easeOut(p)));
      this.wake(dt, dt > 0 ? (this.boat.x - prev) / dt : 0);
      if (p >= 1) {
        this.phase = 1;
        const seat = this.boat.anchors.seat;
        this.hopFrom = { x: this.boat.x + seat.x, y: this.boat.y + seat.y };
        this.rider?.destroy();
        this.rider = null;
        this.walker = makeAvatar(this, this.hopFrom.x, this.hopFrom.y, { anim: 'idle' }).setDepth(25);
      }
    }
    // Beat 2: hop out onto the sand.
    const land = { x: Math.round(shoreX(WATER + 3)) + 6, y: WATER + 3 };
    if (this.phase === 1 && this.walker) {
      const p = seg(t, ARRIVE, HOP_END);
      this.walker.x = Math.round(lerp(this.hopFrom.x, land.x, p));
      this.walker.y = Math.round(lerp(this.hopFrom.y, land.y, p) - Math.sin(p * Math.PI) * 8);
      if (p >= 1) { this.phase = 2; playAvatar(this.walker, 'walk'); }
    }
    // Beat 3: walk up to tonight's location.
    if (this.phase === 2 && this.walker) {
      const p = seg(t, HOP_END, WALK_END);
      this.walker.x = Math.round(lerp(land.x, this.stand.x, p));
      this.walker.y = Math.round(lerp(land.y, this.stand.y, p));
      if (p >= 1) { this.phase = 3; playAvatar(this.walker, 'idle'); }
    }
    // Beat 4: lights on, coals or windows glowing, first smoke or steam.
    for (const b of this.bulbs) {
      b.show(t >= b.at && !(b.at > 2.1 && t < b.at + 0.06 && t > b.at + 0.02));
    }
    const heat = seg(t, 1.9, 2.4);
    const flicker = 0.85 + Math.sin(t * 23) * 0.08 + Math.sin(t * 37) * 0.07;
    for (const g of this.glows) g.img.setAlpha(heat * g.peak * (g.flicker ? flicker : 1));
    if (t > 1.95) {
      this.smokeClock += dt;
      const sm = this.smoke;
      while (this.smokeClock >= 0.11) {
        this.smokeClock -= 0.11;
        this.spawn('smoke', sm.x + Phaser.Math.Between(-4, 4), sm.y, {
          vx: Phaser.Math.Between(-3, 5), vy: -Phaser.Math.Between(10, 16), life: 1.1, tint: sm.tint, alpha: sm.alpha, depth: 44, grow: 0.9,
        });
      }
    }
  }
}
