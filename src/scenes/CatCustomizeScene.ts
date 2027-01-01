// Harbor > Your Cat: customize the dock tom. Breed, size, base coat, fur pattern,
// pattern color and expression, all free and saved as you pick. The canvas shows a sunset pier with a big live
// pixel-art preview of the cat (blinks, tail swish, breathing; click him to pet: hearts + purr);
// the controls are HTML "Boathouse Lantern" glass (src/ui/dom/catLookOverlay.ts).
import Phaser from 'phaser';
import {
  BREEDS, COAT_COLORS, DEFAULT_CAT, PATTERNS, PATTERN_COLORS, SIZES, EXPRESSIONS, type CatCosmetics,
} from '../config/catCosmeticsData';
import { attachBackdrop, backdropModule, captureArt, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { PierSet } from '../render3d/ScreenBackdrops3D';
import type { PierState } from '../render3d/screens/pier';
import { state } from '../state/GameState';
import { hangPierLights } from '../ui/pierLights';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { catLookOf, collarEarned, collarOn, setCollar } from '../systems/CatCare';
import { bayer, css, ditherGradient, lerpRGB, rgb, silhouette } from '../ui/art';
import { CatLookOverlay, type CatLookPart, type CatLookSection } from '../ui/dom/catLookOverlay';
import type { CollaredLook } from '../ui/cat/paintCat';
import { drawCatPose, drawHeart, type CatPose } from '../ui/shop/harborArt';
import { light, Shimmer, vignette } from '../ui/screens/shine';
import { onAction, setSteps } from '../ui/actions';
import { laneNote } from '../ui/dom/toastLane';
import { goTo } from '../ui/widgets';

const PIER_3D = backdropModule<PierState>(() => import('../render3d/ScreenBackdrops3D').then((m) => m.PierSet));

export interface CatCustomizeData { returnTo?: string; }

const W = 480, H = 270;
const WATER_Y = 150;
const DECK_Y = 214; // top of the pier planks where the cat stands
const SCALE = 4; // preview scale in world px per sprite px (8 canvas px)
const CAT_CX = 138; // preview center (the DOM panel covers the right side)

interface Heart { x: number; y: number; age: number; }

export class CatCustomizeScene extends Phaser.Scene {
  private data0: CatCustomizeData = {};
  private ui!: CatLookOverlay;
  private g!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private hit!: Phaser.GameObjects.Zone;
  private section: CatLookSection = 'breed';
  private pose: CatPose = 'sit';
  private t = 0;
  private blinkIn = 2;
  private blinkT = 0;
  private happyT = 0;
  private mouthT = 0;
  private meowIn = 6;
  private purrAt = -9;
  private hearts: Heart[] = [];
  private walkX = 0;
  private walkDir = 1;
  private shimmer!: Shimmer;
  private backdrop: BackdropHandle<PierState, PierSet> | null = null;
  private shadow!: Phaser.GameObjects.Graphics;

  constructor() { super('CatCustomize'); }

  init(data: CatCustomizeData): void {
    this.data0 = data ?? {};
    this.t = 0;
    this.section = 'breed';
    this.pose = 'sit';
    this.hearts = [];
    this.walkX = 0;
    this.walkDir = 1;
    this.happyT = 0;
    this.mouthT = 0;
  }

  private get look(): CatCosmetics { return state.catCosmetics; }
  /** The cat on show: his look, and the collar if he wears it. */
  private get dressed(): CollaredLook { return { ...catLookOf(state), collar: collarOn(state) }; }

  create(): void {
    this.cameras.main.fadeIn(250, 23, 20, 28);
    // The 3D pier brings its own cat, shadow and sunset; hearts and the petting zone stay in Phaser.
    const art = captureArt(this, () => {
      this.ensureBackdrop();
      this.add.image(0, 0, 'catlook-bg').setOrigin(0);
      light(this, 228, WATER_Y - 12, 130, 0xffb060, 0.5);
      this.shimmer = new Shimmer(this, { x: 228, top: WATER_Y, bottom: DECK_Y, color: 0xffe2a0, swell: 0xffd0b0 });
      vignette(this, 0.45);
      hangPierLights(this, [{ from: [17, 70], to: [262, 70], count: 10, sag: 20 }], [[17, 68, DECK_Y + 4], [262, 68, DECK_Y + 4]]);
      this.shadow = this.add.graphics();
      this.g = this.add.graphics().setScale(SCALE);
    }).objects;
    this.fx = this.add.graphics().setScale(2);
    this.hit = this.add.zone(CAT_CX, DECK_Y - 40, 120, 90).setInteractive({ cursor: 'pointer' });
    this.hit.on('pointerdown', () => this.pet());

    this.ui = new CatLookOverlay(this, {
      onSection: (s) => { audio.click(); this.section = s; this.refresh(); },
      onPick: (s, i) => this.pick(s, i),
      onPose: (p) => { audio.click(); this.pose = p; this.walkX = 0; this.refresh(); },
      onRandom: () => this.randomize(),
      onReset: () => { audio.click(); state.catCosmetics = { ...DEFAULT_CAT }; this.saved('Back to the classic dock tom'); },
      onCollar: (on) => {
        audio.click();
        setCollar(state, on);
        this.saved(on ? 'Red collar on' : 'Red collar off');
      },
      onBack: () => this.leave(),
    });
    setSteps(this, () => (this.input.enabled ? 'cat.look' : null));
    onAction(this, (e) => {
      if (!e.down) return;
      if (e.id === 'back') this.leave();
      else if (e.id === 'petCat') this.pet();
      else if (e.id === 'tabPrev' || e.id === 'tabNext') this.ui.turnTab(e.id === 'tabNext' ? 1 : -1);
    });
    this.refresh();
    this.backdrop = attachBackdrop<PierState, PierSet>(this, {
      module: PIER_3D, state: () => ({ mode: 'cat', lanterns: state.keepsakes.lanterns, cat: this.dressed }), on3d: (on) => showArt(this, art, !on),
    });
  }

  // ------------------------------------------------------------------ state

  private pick(s: CatLookPart, i: number): void {
    audio.click();
    const c = { ...this.look };
    if (s === 'breed') {
      // Picking a breed dresses him in its signature colors; every color stays changeable below.
      const b = BREEDS[i];
      Object.assign(c, { breed: i, ...b.suggest });
      state.catCosmetics = c;
      this.saved(`${b.name}! Signature colors on`);
      this.pet(true);
      return;
    }
    if (s === 'expression') {
      // A nap, a pet or a blink would hide the face just picked.
      c.expression = i;
      if (this.pose === 'nap') this.pose = 'sit';
      this.happyT = this.blinkT = 0;
      this.blinkIn = 2;
    } else if (s === 'size') c.size = i;
    else if (s === 'coat') c.coat = i;
    else if (s === 'pattern') c.pattern = i;
    else c.patternColor = i;
    state.catCosmetics = c;
    this.saved();
  }

  private randomize(): void {
    audio.click();
    const r = (n: number) => Math.floor(Math.random() * n);
    state.catCosmetics = { breed: r(BREEDS.length), size: r(SIZES.length), coat: r(COAT_COLORS.length), pattern: r(PATTERNS.length), patternColor: r(PATTERN_COLORS.length), expression: r(EXPRESSIONS.length) };
    this.saved('A brand new dock cat');
    this.pet(true);
  }

  private saved(msg?: string): void {
    SaveSystem.save();
    if (msg) laneNote(this, msg);
    this.refresh();
  }

  private refresh(): void {
    const c = this.look;
    const b = BREEDS[c.breed];
    this.ui.render({
      section: this.section,
      pose: this.pose,
      title: `${SIZES[c.size].name} ${b.name}`,
      sub: `${COAT_COLORS[c.coat].name} coat · ${PATTERNS[c.pattern].name}${PATTERNS[c.pattern].id === 'solid' ? '' : ` in ${PATTERN_COLORS[c.patternColor].name}`}`,
      breeds: BREEDS.map((x, i) => ({ label: x.name, note: x.blurb, selected: i === c.breed })),
      sizes: SIZES.map((x, i) => ({ label: x.name, note: x.blurb, selected: i === c.size })),
      coats: COAT_COLORS.map((x, i) => ({ label: x.name, color: x.color, selected: i === c.coat })),
      patterns: PATTERNS.map((x, i) => ({ label: x.name, selected: i === c.pattern })),
      patternColors: PATTERN_COLORS.map((x, i) => ({ label: x.name, color: x.color, selected: i === c.patternColor })),
      patternColorMuted: PATTERNS[c.pattern].id === 'solid',
      look: c,
      collar: collarEarned(state) ? collarOn(state) : null,
    });
  }

  private pet(quiet = false): void {
    this.happyT = 1.3;
    for (let i = 0; i < 3; i++) this.hearts.push({ x: CAT_CX / 2 + (Math.random() * 16 - 8), y: (DECK_Y - 70) / 2, age: -i * 0.15 });
    if (!quiet && this.t - this.purrAt > 1.2) { audio.purr('tom'); this.purrAt = this.t; }
    else if (quiet) { this.mouthT = 0.4; audio.meow('tom', 0.7); }
  }

  private leave(): void { SaveSystem.save(); goTo(this, this.data0.returnTo ?? 'UpgradeShop'); }

  // ------------------------------------------------------------------ loop

  update(_t: number, dms: number): void {
    const dt = Math.min(dms, 100) / 1000;
    this.t += dt;
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) { this.blinkT = 0.14; this.blinkIn = 2.2 + Math.random() * 3; }
    this.blinkT = Math.max(0, this.blinkT - dt);
    this.happyT = Math.max(0, this.happyT - dt);
    this.mouthT = Math.max(0, this.mouthT - dt);
    this.meowIn -= dt;
    if (this.meowIn <= 0) { this.meowIn = 9 + Math.random() * 8; if (this.pose !== 'nap') { this.mouthT = 0.45; audio.meow('tom', 0.45); } }

    // Strolling back and forth across the pier in Walk.
    let step = false;
    if (this.pose === 'walk') {
      this.walkX += this.walkDir * 6 * dt;
      if (Math.abs(this.walkX) > 7) this.walkDir *= -1;
      step = Math.floor(this.t * 5.5) % 2 === 0;
    }

    // Draw at sprite x 0, then place (and mirror, while strolling left) the scaled Graphics itself.
    const g = this.g;
    g.clear();
    const baseY = DECK_Y / SCALE;
    const look = this.dressed, st = { pose: this.pose, blink: this.blinkT > 0, happy: this.happyT > 0, mouth: this.mouthT > 0, step, t: this.t };
    const size = drawCatPose(g, look, 0, Math.round(baseY), st);
    const cx = CAT_CX + (this.pose === 'walk' ? Math.round(this.walkX) * SCALE : 0);
    const flip = this.pose === 'walk' && this.walkDir < 0;
    g.setScale(flip ? -SCALE : SCALE, SCALE).setX(Math.round(cx + (flip ? 1 : -1) * (size.w * SCALE) / 2));
    this.backdrop?.current?.setCat(look, st, cx - CAT_CX, flip);
    this.shadow.clear().fillStyle(0x2a1810, 0.35).fillEllipse(cx, DECK_Y + 1, size.w * SCALE + 8, 7);
    this.hit.setPosition(cx, DECK_Y - (size.h * SCALE) / 2).setSize(size.w * SCALE + 10, size.h * SCALE + 6);

    // Hearts (world scale 2 so they read).
    const fx = this.fx;
    fx.clear();
    for (const hh of this.hearts) {
      hh.age += dt;
      if (hh.age < 0) continue;
      const a = hh.age < 0.7 ? 1 : Math.max(0, 1 - (hh.age - 0.7) / 0.5);
      drawHeart(fx, hh.x + Math.sin(hh.age * 5 + hh.x) * 2, hh.y - hh.age * 14, a);
    }
    this.hearts = this.hearts.filter((hh) => hh.age < 1.2);
    if (this.pose === 'nap') {
      // z's drifting up.
      const zf = (this.t % 2.4) / 2.4;
      fx.fillStyle(0xfff6ea, zf < 0.7 ? 0.9 : 0.9 * (1 - (zf - 0.7) / 0.3));
      const zx = CAT_CX / 2 + 12 + zf * 5, zy = (DECK_Y - 34) / 2 - zf * 12;
      fx.fillRect(zx, zy, 3, 1).fillRect(zx + 1, zy + 1, 1, 1).fillRect(zx, zy + 2, 3, 1);
    }

    if (!this.backdrop?.active) this.shimmer.update(dt);
  }

  // ------------------------------------------------------------------ art

  /** Sunset pier: dusky sky, Seongsan on the horizon, a low sun, and warm wooden planks up front. */
  private ensureBackdrop(): void {
    if (this.textures.exists('catlook-bg')) return;
    const tex = this.textures.createCanvas('catlook-bg', W, H)!;
    const ctx = tex.getContext();
    ditherGradient(ctx, 0, 0, W, WATER_Y, [0x2a2458, 0x6a4a86, 0xc8708a, 0xf0a070, 0xfbd890], 10);
    ctx.fillStyle = css(rgb(0xfff2c0));
    for (let yy = -11; yy <= 11; yy++) { const hw = Math.round(Math.sqrt(121 - yy * yy)); ctx.fillRect(228 - hw, WATER_Y - 12 + yy, hw * 2, 1); }
    silhouette(ctx, 300, W, WATER_Y, (x) => { const d = Math.abs(x - 400); return d < 26 ? 24 - Math.max(0, d - 16) * 1.2 : Math.max(0, 8 - (d - 26) * 0.3); }, css(rgb(0x3a2c58)));
    silhouette(ctx, 0, 200, WATER_Y, (x) => { const d = (x - 70) / 120; return Math.max(0, 16 * (1 - d * d)); }, css(rgb(0x4a3a6e)));
    const top = rgb(0xe8a07a), deep = rgb(0x2a3a6a);
    const img = ctx.createImageData(W, DECK_Y - WATER_Y);
    for (let yy = 0; yy < DECK_Y - WATER_Y; yy++) {
      const f = yy / (DECK_Y - WATER_Y - 1);
      for (let xx = 0; xx < W; xx++) {
        const lvl = Math.min(4, Math.floor(f * 4 + bayer(xx, yy)));
        const c = lerpRGB(top, deep, lvl / 4);
        const k = (yy * W + xx) * 4;
        img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, WATER_Y);
    ctx.fillStyle = css(rgb(0xfff0c0)); ctx.fillRect(0, WATER_Y, W, 1);
    ctx.fillStyle = css(rgb(0xfbd890));
    for (let yy = 3; yy < DECK_Y - WATER_Y; yy += 3) {
      const spread = 5 + yy * 0.7;
      for (let xx = 228 - spread; xx < 228 + spread; xx += 5) ctx.fillRect(Math.round(xx + ((yy * 13) % 4)), WATER_Y + yy, 2, 1);
    }
    // Pier planks: warm boards with dark gaps and nail heads, lit from the sunset.
    for (let y = DECK_Y; y < H; y++) {
      const row = Math.floor((y - DECK_Y) / 9);
      ctx.fillStyle = css(rgb(y === DECK_Y ? 0xe8b070 : (y - DECK_Y) % 9 === 8 ? 0x3a2014 : row % 2 ? 0x9a6034 : 0xa86a3a));
      ctx.fillRect(0, y, W, 1);
    }
    for (let row = 0; row * 9 + DECK_Y < H; row++) {
      for (let x = (row % 2) * 30; x < W; x += 60) {
        ctx.fillStyle = css(rgb(0x3a2014)); ctx.fillRect(x, DECK_Y + row * 9 + 1, 1, 7);
        ctx.fillStyle = css(rgb(0x5a3a24)); ctx.fillRect(x + 3, DECK_Y + row * 9 + 3, 1, 1);
      }
    }
    // Pier posts and a coil of rope on the left.
    for (const px of [14, 262]) {
      ctx.fillStyle = css(rgb(0x4a2c1a)); ctx.fillRect(px, DECK_Y - 22, 7, 22);
      ctx.fillStyle = css(rgb(0x8a5a34)); ctx.fillRect(px + 1, DECK_Y - 22, 3, 22);
      ctx.fillStyle = css(rgb(0xa06a3e)); ctx.fillRect(px, DECK_Y - 23, 7, 2);
    }
    ctx.fillStyle = css(rgb(0xd8c090));
    for (let a = 0; a < 3; a++) ctx.fillRect(34 + a, DECK_Y - 4 + a, 14 - a * 2, 1);
    ctx.fillStyle = css(rgb(0xa08a60)); ctx.fillRect(36, DECK_Y - 1, 10, 1);
    tex.refresh();
  }
}
