// Harbor > Boat Look: hull paint for every boat, decals for upgraded boats, and freehand painting for the hull and a flag.
// Your boat (and you) bob in the harbor at golden hour, as a solid hull in 3D or pixel art in 2D Lite; the
// controls are HTML "Boathouse Lantern" glass (src/ui/dom/boatLookOverlay.ts).
// Pick a swatch or decal to try it on in the live preview; buy or equip it with the action button.
// The Hull and Flag tabs haul the boat into the boathouse (src/ui/paint/boatStudio.ts), the same in both graphics modes.
import Phaser from 'phaser';
import { DECALS, DECAL_COLORS, DECAL_COST, FIRST_DECAL_LEVEL, PAINTS, PAINT_COST } from '../config/boatCosmeticsData';
import { RIVALS } from '../config/rivalData';
import { BOATS } from '../config/upgradeData';
import { attachBackdrop, backdropModule, captureArt, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { PierSet } from '../render3d/ScreenBackdrops3D';
import type { PierState } from '../render3d/screens/pier';
import { state, type BoatCosmetics } from '../state/GameState';
import { hangPierLights } from '../ui/pierLights';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { bayer, css, ditherGradient, lerpRGB, rgb, silhouette } from '../ui/art';
import { makeAvatar } from '../ui/avatarArt';
import { BoatView, currentBoatLook, factoryHullOf, type BoatLook } from '../ui/boatArt';
import { BoatLookOverlay, type BoatLookTab } from '../ui/dom/boatLookOverlay';
import { BoatStudio } from '../ui/paint/boatStudio';
import { light, Shimmer, vignette } from '../ui/screens/shine';
import { stickerTexture } from '../ui/stickers';
import { onAction, setSteps } from '../ui/actions';
import { laneNote } from '../ui/dom/toastLane';
import { goTo, money } from '../ui/widgets';

const PIER_3D = backdropModule<PierState>(() => import('../render3d/ScreenBackdrops3D').then((m) => m.PierSet));

export interface BoatCustomizeData { returnTo?: string; }

const W = 480, H = 270;
const WATER_Y = 176; // waterline of the full-screen harbor backdrop
const TABS: readonly BoatLookTab[] = ['paint', 'decal', 'hull', 'flag'];
const BOAT_X = 138; // the DOM panel covers the right side of the screen

export class BoatCustomizeScene extends Phaser.Scene {
  private data0: BoatCustomizeData = {};
  private boat!: BoatView;
  private ui!: BoatLookOverlay;
  private studio!: BoatStudio;
  private tab: BoatLookTab = 'paint';
  private leaving = false;
  private selPaint = -1; // paint under consideration (-1 = factory finish)
  private selDecal = -1; // decal under consideration (-1 = none)
  private shimmer!: Shimmer;
  private backdrop: BackdropHandle<PierState, PierSet> | null = null;

  constructor() { super('BoatCustomize'); }

  init(data: BoatCustomizeData): void {
    this.data0 = data ?? {};
    this.backdrop = null;
    this.tab = 'paint';
    this.leaving = false;
  }

  private get level(): number { return state.boatLevel; }
  private get hasDecals(): boolean { return this.level >= FIRST_DECAL_LEVEL && !!DECALS[this.level]; }

  create(): void {
    this.cameras.main.fadeIn(250, 23, 20, 28);
    const zoom = this.level <= 2 ? 3 : 2;
    this.studio = new BoatStudio(this, { exit: () => this.exit(), asking: (on) => this.ui.freeze(on), turn: (t) => this.openTab(t) });
    const art = captureArt(this, () => {
      this.ensureBackdrop();
      this.add.image(0, 0, 'boatlook-bg').setOrigin(0);
      light(this, 196, WATER_Y - 16, 120, 0xffb060, 0.5);
      this.shimmer = new Shimmer(this, { x: 196, top: WATER_Y, bottom: H, color: 0xffe2a0, swell: 0xbff0e8 });
      hangPierLights(this, [{ from: [24, 96], to: [-26, 96], count: 3, sag: 8 }], [[24, 94, WATER_Y - 28]]);
      // The hull's shade on the water.
      this.add.ellipse(BOAT_X, WATER_Y + 5, 62 * zoom, 5 * zoom, 0x0c1c34, 0.42);
      this.boat = new BoatView(this, BOAT_X, WATER_Y, this.previewLook()).setScale(zoom).setRodVisible(false);
      this.boat.attachRider(makeAvatar(this, 0, 0, { anim: 'sit' }));
      vignette(this, 0.5);
    }).objects;

    this.selPaint = state.paintFor(this.level);
    this.selDecal = this.hasDecals ? state.decalsFor(this.level).active : -1;

    const got = [...new Set(state.rivalsPassed)].sort((a, b) => a - b);
    this.ui = new BoatLookOverlay(this, {
      boatName: BOATS[this.level - 1].name,
      level: this.level,
      firstDecalBoat: BOATS[FIRST_DECAL_LEVEL - 1].name,
      stickers: got.map((r) => this.textures.getBase64(stickerTexture(this, r)) as string),
      stickerNote: got.length ? `${got.length} of ${RIVALS.length} rival stickers` : 'Beat a rival to earn a cooler sticker',
      onTab: (t) => this.openTab(t),
      onPick: (i) => { audio.click(); if (this.tab === 'paint') this.selPaint = i; else this.selDecal = i; this.refresh(); },
      onColor: (i) => this.setDecalColor(i),
      onAct: () => this.act(),
      onBack: () => this.studio.leave(),
    });
    setSteps(this, () => (this.leaving ? null : this.painting ? 'studio.paint' : 'boat.look'));
    onAction(this, (e) => {
      if (this.painting) this.studio.action(e);
      else if (!e.down) return;
      else if (e.id === 'back') this.studio.leave();
      else if (e.id === 'tabPrev' || e.id === 'tabNext') { this.openTab(TABS[(TABS.indexOf(this.tab) + (e.id === 'tabNext' ? 1 : TABS.length - 1)) % TABS.length]); if (!this.painting) this.ui.focusPick(); }
    });
    this.refresh();
    this.backdrop = attachBackdrop<PierState, PierSet>(this, {
      module: PIER_3D,
      state: () => ({ mode: 'boat', lanterns: state.keepsakes.lanterns, boat: this.previewLook(), avatar: state.avatar, zoom }),
      on3d: (on) => showArt(this, art, !on),
    });
  }

  update(_t: number, dms: number): void {
    if (!this.backdrop?.active) this.shimmer.update(Math.min(dms, 100) / 1000);
    this.studio.update(Math.min(dms / 1000, 0.05));
  }

  private get painting(): boolean { return this.tab === 'hull' || this.tab === 'flag'; }
  private openTab(t: BoatLookTab): void {
    if (t === this.tab) return;
    audio.click();
    this.tab = t;
    this.studio.open(t === 'hull' || t === 'flag' ? t : null);
    if (this.painting) this.ui.paintingTab(t); else this.refresh();
  }

  // ------------------------------------------------------------------ state

  private owned(tab: BoatLookTab, index: number): boolean {
    if (index < 0) return true;
    return tab === 'paint' ? state.boatCosmetics.ownedPaints.includes(index) : state.decalsFor(this.level).owned.includes(index);
  }

  private equipped(tab: BoatLookTab): number {
    return tab === 'paint' ? state.paintFor(this.level) : this.hasDecals ? state.decalsFor(this.level).active : -1;
  }

  private cost(tab: BoatLookTab): number { return tab === 'paint' ? PAINT_COST : DECAL_COST; }

  private status(tab: BoatLookTab, index: number): { status: string; kind: 'on' | 'owned' | 'price' | 'short' } {
    if (index === this.equipped(tab)) return { status: 'On', kind: 'on' };
    if (this.owned(tab, index)) return { status: index < 0 ? 'Free' : 'Owned', kind: 'owned' };
    const c = this.cost(tab);
    return { status: money(c), kind: state.money >= c ? 'price' : 'short' };
  }

  private previewLook(): BoatLook {
    const c = state.boatCosmetics;
    const cosmetics: BoatCosmetics = { ownedPaints: c.ownedPaints, paints: { ...c.paints, [this.level]: this.selPaint }, decals: { ...c.decals } };
    if (this.hasDecals) {
      const d = state.decalsFor(this.level);
      cosmetics.decals[this.level] = { owned: d.owned, active: this.selDecal, color: d.color };
    }
    return { ...currentBoatLook(), cosmetics, ...this.studio.art };
  }

  private refresh(): void {
    this.boat.setLook(this.previewLook());
    this.backdrop?.sync();
    const tab = this.tab;
    const sel = tab === 'paint' ? this.selPaint : this.selDecal;
    const paintRows = [{ index: -1, label: 'Factory finish', swatch: factoryHullOf(this.level) },
      ...PAINTS.map((p, i) => ({ index: i, label: p.name, swatch: p.hull }))]
      .map((r) => ({ ...r, ...this.status('paint', r.index), selected: r.index === this.selPaint }));
    const decalRows = this.hasDecals
      ? [{ index: -1, label: 'No decal' }, ...DECALS[this.level].map((d, i) => ({ index: i, label: d.name }))]
        .map((r) => ({ ...r, swatch: null, ...this.status('decal', r.index), selected: r.index === this.selDecal }))
      : [];

    // Action button for the active tab.
    let action: { label: string; enabled: boolean; primary: boolean };
    const noun = tab === 'paint' ? 'paint' : 'decal';
    const c = this.cost(tab);
    if (tab === 'decal' && !this.hasDecals) action = { label: 'Decals need a bigger boat', enabled: false, primary: false };
    else if (sel === this.equipped(tab)) action = { label: sel < 0 ? (tab === 'paint' ? 'Factory finish on' : 'No decal on') : `${tab === 'paint' ? 'Paint' : 'Decal'} equipped`, enabled: false, primary: false };
    else if (this.owned(tab, sel)) action = { label: sel < 0 ? (tab === 'paint' ? 'Use factory finish' : 'Remove decal') : `Equip ${noun}`, enabled: true, primary: true };
    else if (state.money >= c) action = { label: `Buy for ${money(c)}`, enabled: true, primary: true };
    else action = { label: `Need ${money(c - state.money)} more`, enabled: false, primary: false };

    this.ui.render({
      tab, wallet: `${money(state.money)} to spend`,
      paintRows, decalRows, hasDecals: this.hasDecals,
      decalColor: this.hasDecals ? state.decalsFor(this.level).color : 0,
      decalColors: DECAL_COLORS.map((d) => ({ name: d.name, color: d.color })),
      paintCost: money(PAINT_COST), decalCost: money(DECAL_COST),
      hullPainted: this.studio.art.hullArt !== null,
      action,
    });
  }

  private act(): void {
    const tab = this.tab;
    if (tab === 'decal' && !this.hasDecals) return;
    const i = tab === 'paint' ? this.selPaint : this.selDecal;
    const name = i < 0 ? '' : tab === 'paint' ? PAINTS[i].name : DECALS[this.level][i].name;
    if (!this.owned(tab, i)) {
      const c = this.cost(tab);
      if (state.money < c) return;
      state.money -= c;
      if (tab === 'paint') state.boatCosmetics.ownedPaints.push(i);
      else state.decalsFor(this.level).owned.push(i);
      audio.coin();
      laneNote(this, `Bought ${name}`);
    } else {
      audio.click();
      laneNote(this, i < 0 ? (tab === 'paint' ? 'Back to the factory finish' : 'Decal removed') : `${name} on`);
    }
    if (tab === 'paint') state.boatCosmetics.paints[this.level] = i;
    else state.decalsFor(this.level).active = i;
    SaveSystem.save();
    this.refresh();
  }

  private setDecalColor(i: number): void {
    if (!this.hasDecals) return;
    audio.click();
    state.decalsFor(this.level).color = i;
    SaveSystem.save();
    this.refresh();
  }

  private exit(): void { this.leaving = true; SaveSystem.save(); goTo(this, this.data0.returnTo ?? 'UpgradeShop'); }

  // ------------------------------------------------------------------ art

  /** Full-screen harbor at golden hour: Seongsan Ilchulbong, a basalt breakwater and a red lighthouse. */
  private ensureBackdrop(): void {
    if (this.textures.exists('boatlook-bg')) return;
    const tex = this.textures.createCanvas('boatlook-bg', W, H)!;
    const ctx = tex.getContext();
    ditherGradient(ctx, 0, 0, W, WATER_Y, [0x232458, 0x4a3f7e, 0x9a5f86, 0xe08a6a, 0xf8d488], 9);
    // Sun low over the water.
    ctx.fillStyle = css(rgb(0xfff2c0));
    for (let yy = -9; yy <= 9; yy++) { const hw = Math.round(Math.sqrt(81 - yy * yy)); ctx.fillRect(196 - hw, WATER_Y - 16 + yy, hw * 2, 1); }
    // Seongsan Ilchulbong: a flat-topped tuff cone with a ridged rim.
    silhouette(ctx, 0, 150, WATER_Y, (x) => {
      const d = Math.abs(x - 62);
      const cone = d < 30 ? 32 - Math.max(0, d - 20) * 1.1 + (d < 20 ? (d % 5 === 0 ? 1 : 0) : 0) : Math.max(0, 11 - (d - 30) * 0.35);
      return Math.max(cone, x < 8 ? 12 : 0);
    }, css(rgb(0x3a3058)));
    silhouette(ctx, 0, 150, WATER_Y, (x) => { const d = Math.abs(x - 62); return d < 28 ? 5 + (28 - d) * 0.25 : 2; }, css(rgb(0x2a2448)));
    // Distant Hallasan ridge behind the breakwater.
    silhouette(ctx, 150, W, WATER_Y, (x) => { const d = (x - 360) / 140; return Math.max(0, 22 * (1 - d * d)); }, css(rgb(0x4a3f6e)));
    // Basalt breakwater and lighthouse.
    silhouette(ctx, 205, W, WATER_Y, (x) => 7 + ((x * 7) % 3 === 0 ? 1 : 0), css(rgb(0x231e30)));
    const lx = 236;
    for (let yy = 0; yy < 28; yy++) {
      const band = Math.floor(yy / 4) % 2 === 0;
      ctx.fillStyle = css(rgb(band ? 0xe0503a : 0xeaf4ef));
      const half = 3 + Math.floor(yy / 9);
      ctx.fillRect(lx - half, WATER_Y - 35 + yy, half * 2, 1);
    }
    ctx.fillStyle = css(rgb(0x141020)); ctx.fillRect(lx - 4, WATER_Y - 40, 8, 5);
    ctx.fillStyle = css(rgb(0xffe08a)); ctx.fillRect(lx - 2, WATER_Y - 39, 4, 3);
    ctx.fillStyle = css(rgb(0x141020)); ctx.fillRect(lx - 3, WATER_Y - 42, 6, 2);
    // Water: warm-lit turquoise into deep teal, dithered, with a sun path.
    const top = rgb(0x5fc6c0), deep = rgb(0x173a5a);
    const img = ctx.createImageData(W, H - WATER_Y);
    for (let yy = 0; yy < H - WATER_Y; yy++) {
      const f = yy / (H - WATER_Y - 1);
      for (let xx = 0; xx < W; xx++) {
        const lvl = Math.min(4, Math.floor(f * 4 + bayer(xx, yy)));
        const c = lerpRGB(top, deep, lvl / 4);
        const k = (yy * W + xx) * 4;
        img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, WATER_Y);
    ctx.fillStyle = css(rgb(0xffffff)); ctx.fillRect(0, WATER_Y, W, 1);
    ctx.fillStyle = css(rgb(0xf8d488));
    for (let yy = 2; yy < 60; yy += 3) {
      const spread = 6 + yy * 0.8;
      for (let xx = 196 - spread; xx < 196 + spread; xx += 5) ctx.fillRect(Math.round(xx + ((yy * 13) % 4)), WATER_Y + yy, 2, 1);
    }
    // Dock pilings on the left edge.
    for (const px of [6, 22]) {
      ctx.fillStyle = css(rgb(0x3a2214)); ctx.fillRect(px, WATER_Y - 30, 6, 70);
      ctx.fillStyle = css(rgb(0x6e4530)); ctx.fillRect(px + 1, WATER_Y - 30, 3, 70);
      ctx.fillStyle = css(rgb(0x8a5a34)); ctx.fillRect(px, WATER_Y - 31, 6, 2);
    }
    ctx.fillStyle = css(rgb(0x4a2c1a)); ctx.fillRect(0, WATER_Y - 32, 34, 4);
    ctx.fillStyle = css(rgb(0xa06a3e)); ctx.fillRect(0, WATER_Y - 32, 34, 1);
    tex.refresh();
  }
}
