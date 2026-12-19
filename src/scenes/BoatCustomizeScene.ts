// Harbor > Boat Customization: kayak paints and upgraded-boat decals.
// Pick a row to try it on in the live preview; buy or equip it with the action button.
import Phaser from 'phaser';
import { GAME_WIDTH, GLASS } from '../config/gameConfig';
import { DECALS, DECAL_COLORS, DECAL_COST, FACTORY_KAYAK_HULL, PAINTS, PAINT_COST } from '../config/boatCosmeticsData';
import { RIVALS } from '../config/rivalData';
import { BOATS } from '../config/upgradeData';
import { state, type BoatCosmetics } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { bayer, css, ditherGradient, lerpRGB, rgb, silhouette } from '../ui/art';
import { makeAvatar } from '../ui/avatarArt';
import { BoatView, type BoatLook } from '../ui/boatArt';
import { INKS, harborBackdrop, windowFrame } from '../ui/gearPreview';
import { shade } from '../ui/boat/shade';
import { stickerTexture } from '../ui/stickers';
import { button, glassPanel, glassPill, goTo, money, onKey, text, type Button } from '../ui/widgets';

export interface BoatCustomizeData { returnTo?: string; }

const INK = 0x141020;
// Preview window (inside the left panel).
const WIN = { x: 14, y: 50, w: 224, h: 132 };
const WATER_Y = 104; // waterline inside the window
const LIST = { x: 250, y: 44, w: 222, h: 188 };

interface Row { label: string; swatch: number | null; index: number; }

export class BoatCustomizeScene extends Phaser.Scene {
  private data0: BoatCustomizeData = {} as BoatCustomizeData;
  private boat!: BoatView;
  private selected = -1; // paint or decal index under consideration (-1 = factory finish / no decal)
  private rows: Row[] = [];
  private rowGfx!: Phaser.GameObjects.Graphics;
  private rowTexts: { name: Phaser.GameObjects.Text; status: Phaser.GameObjects.Text }[] = [];
  private hover = -2;
  private action!: Button;
  private moneyText!: Phaser.GameObjects.Text;
  private moneyPill!: Phaser.GameObjects.Graphics;
  private toast!: Phaser.GameObjects.Text;
  private toastT = 0;
  private colorGfx: Phaser.GameObjects.Graphics | null = null;
  private glints!: Phaser.GameObjects.Graphics;
  private t = 0;
  private rowH = 13;
  private rowsY = 62;

  constructor() { super('BoatCustomize'); }

  init(data: BoatCustomizeData): void {
    this.data0 = data ?? ({} as BoatCustomizeData);
    this.rows = []; this.rowTexts = []; this.hover = -2; this.colorGfx = null; this.t = 0; this.toastT = 0;
  }

  private get level(): number { return state.boatLevel; }
  private get kayak(): boolean { return this.level === 1; }

  create(): void {
    this.cameras.main.fadeIn(250, 23, 20, 28);
    harborBackdrop(this);
    const g = this.add.graphics();

    // Header
    glassPanel(g, 8, 8, GAME_WIDTH - 16, 30, { radius: 12 });
    text(this, 18, 12, 'Boat customization', { scale: 2, color: GLASS.navy });
    this.moneyPill = this.add.graphics();
    this.moneyText = text(this, GAME_WIDTH - 24, 23, '', { color: GLASS.navy, origin: [1, 0.5], bold: true, shadow: false });

    // Preview
    glassPanel(g, 8, 44, 236, 188, { radius: 12 });
    this.ensureBackdrop();
    this.add.image(WIN.x, WIN.y, 'boatcust-bg').setOrigin(0);
    this.glints = this.add.graphics();
    const scale = this.kayak ? 3 : 2;
    this.boat = new BoatView(this, WIN.x + WIN.w / 2 - (this.kayak ? 6 : 10), WIN.y + WATER_Y, this.previewLook());
    this.boat.setScale(scale).setRodVisible(false);
    this.boat.attachRider(makeAvatar(this, 0, 0, { anim: 'sit' }));
    const mask = this.make.graphics({}, false).fillStyle(0xffffff).fillRect(WIN.x, WIN.y, WIN.w, WIN.h).createGeometryMask();
    this.boat.setMask(mask);
    this.glints.setMask(mask);
    windowFrame(this.add.graphics(), WIN.x, WIN.y, WIN.w, WIN.h, 6);

    const boat = BOATS[this.level - 1];
    text(this, 16, 186, boat.name, { color: GLASS.navy, bold: true });
    this.stickerShelf(16, 199);
    this.toast = text(this, 16, 218, '', { color: GLASS.green, bold: true });

    // Options list
    glassPanel(g, LIST.x, LIST.y, LIST.w, LIST.h, { radius: 12 });
    this.rowGfx = this.add.graphics();
    if (this.kayak) this.buildPaintList(); else this.buildDecalList();
    text(this, LIST.x + 8, LIST.y + LIST.h - 23, 'Owned kayak paints and other boats\'\ndecals stay yours after upgrades.', { color: GLASS.navySoft });

    // Buttons
    button(this, 8, 240, 110, 18, 'Back to harbor', () => this.leave(), { variant: 'secondary' });
    this.action = button(this, GAME_WIDTH - 168, 240, 160, 18, '', () => this.act());
    onKey(this, (e) => { if (e.code === 'Escape') this.leave(); });

    this.selected = this.equipped();
    this.refresh();
  }

  update(_t: number, dms: number): void {
    const dt = Math.min(dms, 100) / 1000;
    this.t += dt;
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.toast.setText(''); }
    // Slow sun glints drifting across the harbor water.
    const g = this.glints;
    g.clear();
    for (let i = 0; i < 7; i++) {
      const y = WIN.y + WATER_Y + 4 + ((i * 5) % 24);
      const x = WIN.x + ((i * 53 + this.t * (6 + i * 1.5)) % (WIN.w + 20)) - 10;
      const a = 0.35 + 0.35 * Math.sin(this.t * 1.5 + i);
      g.fillStyle(0xeaf4ef, a).fillRect(Math.round(x), y, 3 + (i % 3) * 2, 1);
    }
  }

  // ------------------------------------------------------------------ lists

  private buildPaintList(): void {
    text(this, LIST.x + 8, LIST.y + 6, 'Kayak paint', { color: GLASS.navy, bold: true });
    text(this, LIST.x + LIST.w - 8, LIST.y + 6, `${money(PAINT_COST)} each`, { color: GLASS.navySoft, origin: [1, 0] });
    this.rowH = 12; this.rowsY = LIST.y + 19;
    this.rows = [{ label: 'Factory finish', swatch: FACTORY_KAYAK_HULL, index: -1 },
      ...PAINTS.map((p, i) => ({ label: p.name, swatch: p.hull, index: i }))];
    this.makeRows();
  }

  private buildDecalList(): void {
    const name = BOATS[this.level - 1].name;
    text(this, LIST.x + 8, LIST.y + 6, `${name} decals`, { color: GLASS.navy, bold: true });
    text(this, LIST.x + LIST.w - 8, LIST.y + 6, `${money(DECAL_COST)} each`, { color: GLASS.navySoft, origin: [1, 0] });
    this.rowH = 16; this.rowsY = LIST.y + 21;
    this.rows = [{ label: 'No decal', swatch: null, index: -1 },
      ...(DECALS[this.level] ?? []).map((d, i) => ({ label: d.name, swatch: null, index: i }))];
    this.makeRows();

    // Decal color swatches (free).
    const y = this.rowsY + this.rows.length * this.rowH + 8;
    text(this, LIST.x + 8, y, 'Decal color', { color: GLASS.navy, bold: true });
    text(this, LIST.x + LIST.w - 8, y, 'Free', { color: GLASS.navySoft, origin: [1, 0] });
    this.colorGfx = this.add.graphics();
    DECAL_COLORS.forEach((_c, i) => {
      const sx = LIST.x + 10 + i * 25, sy = y + 12;
      this.add.zone(sx + 9, sy + 9, 20, 20).setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.setDecalColor(i));
    });
  }

  private makeRows(): void {
    this.rows.forEach((r, i) => {
      const y = this.rowsY + i * this.rowH;
      const nx = LIST.x + (r.swatch !== null ? 24 : 10);
      const name = text(this, nx, y + (this.rowH - 1) / 2, r.label, { shadow: false, origin: [0, 0.5] });
      const status = text(this, LIST.x + LIST.w - 12, y + (this.rowH - 1) / 2, '', { origin: [1, 0.5], shadow: false, bold: true });
      this.rowTexts.push({ name, status });
      this.add.zone(LIST.x + LIST.w / 2, y + this.rowH / 2, LIST.w - 12, this.rowH).setInteractive({ useHandCursor: true })
        .on('pointerover', () => { this.hover = i; this.drawRows(); })
        .on('pointerout', () => { if (this.hover === i) this.hover = -2; this.drawRows(); })
        .on('pointerdown', () => { audio.click(); this.selected = r.index; this.refresh(); });
    });
  }

  private drawRows(): void {
    const g = this.rowGfx;
    g.clear();
    this.rows.forEach((r, i) => {
      const y = this.rowsY + i * this.rowH;
      const sel = r.index === this.selected;
      const x0 = LIST.x + 5, w = LIST.w - 10;
      const rh = this.rowH - 1, rr = rh / 2;
      if (sel) {
        g.fillStyle(GLASS.shadow, 0.18).fillRoundedRect(x0, y + 1, w, rh, rr);
        g.fillStyle(GLASS.teal).fillRoundedRect(x0, y, w, rh, rr);
        g.fillStyle(0xffffff, 0.25).fillRoundedRect(x0 + 0.5, y + 0.5, w - 1, rh * 0.45, { tl: rr, tr: rr, bl: 0, br: 0 });
      } else if (this.hover === i) {
        g.fillStyle(GLASS.sky, 0.9).fillRoundedRect(x0, y, w, rh, rr);
      } else if (i % 2 === 1) {
        g.fillStyle(GLASS.navy, 0.05).fillRoundedRect(x0, y, w, rh, rr);
      }
      if (r.swatch !== null) this.swatch(g, LIST.x + 9, y + 2, 10, this.rowH - 5, r.swatch);
      const status = this.statusOf(r.index);
      const t = this.rowTexts[i];
      t.name.setTint(sel ? GLASS.white : GLASS.navy);
      t.status.setText(status.label).setTint(sel ? GLASS.white : status.color);
    });
    // Decal color row
    if (this.colorGfx) {
      const cg = this.colorGfx;
      cg.clear();
      const cur = state.decalsFor(this.level).color;
      const y = this.rowsY + this.rows.length * this.rowH + 20;
      DECAL_COLORS.forEach((c, i) => {
        const sx = LIST.x + 10 + i * 25;
        if (i === cur) cg.lineStyle(1.5, GLASS.teal, 1).strokeRoundedRect(sx - 2.5, y - 2.5, 23, 23, 4);
        this.swatch(cg, sx, y, 18, 18, c.color);
      });
    }
  }

  /** A little 3-tone chip: the same warm-highlight / cool-shadow ramp the boats use. */
  private swatch(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, color: number): void {
    const s = shade(color);
    g.fillStyle(INK).fillRect(x, y, w, h);
    g.fillStyle(s.base).fillRect(x + 1, y + 1, w - 2, h - 2);
    g.fillStyle(s.hi).fillRect(x + 1, y + 1, w - 2, 1).fillRect(x + 1, y + 1, 1, h - 2);
    g.fillStyle(s.lo).fillRect(x + 1, y + h - 2, w - 2, 1).fillRect(x + w - 2, y + 2, 1, h - 3);
  }

  // ------------------------------------------------------------------ state

  private owned(index: number): boolean {
    if (index < 0) return true;
    return this.kayak ? state.boatCosmetics.ownedPaints.includes(index) : state.decalsFor(this.level).owned.includes(index);
  }

  private equipped(): number {
    return this.kayak ? state.boatCosmetics.paint : state.decalsFor(this.level).active;
  }

  private get cost(): number { return this.kayak ? PAINT_COST : DECAL_COST; }

  private statusOf(index: number): { label: string; color: number } {
    if (index === this.equipped()) return { label: 'On', color: GLASS.green };
    if (this.owned(index)) return { label: index < 0 ? 'Free' : 'Owned', color: INKS.teal };
    return { label: money(this.cost), color: state.money >= this.cost ? INKS.amber : 0x7a93a8 };
  }

  private previewLook(): BoatLook {
    const c = state.boatCosmetics;
    const cosmetics: BoatCosmetics = { ownedPaints: c.ownedPaints, paint: c.paint, decals: { ...c.decals } };
    if (this.kayak) cosmetics.paint = this.selected;
    else {
      const d = state.decalsFor(this.level);
      cosmetics.decals[this.level] = { owned: d.owned, active: this.selected, color: d.color };
    }
    return { level: this.level, cosmetics, stickers: [...state.rivalsPassed] };
  }

  private refresh(): void {
    this.moneyText.setText(`${money(state.money)} to spend`);
    this.moneyPill.clear();
    glassPill(this.moneyPill, GAME_WIDTH - 32 - this.moneyText.width, 15, this.moneyText.width + 16, 16, { fill: GLASS.gold, shadow: false });
    this.boat.setLook(this.previewLook());
    this.drawRows();
    const i = this.selected;
    const noun = this.kayak ? 'paint' : 'decal';
    if (i === this.equipped()) {
      this.action.setLabel(i < 0 ? (this.kayak ? 'Factory finish on' : 'No decal on') : `${noun === 'paint' ? 'Paint' : 'Decal'} equipped`);
      this.action.setEnabled(false);
    } else if (this.owned(i)) {
      this.action.setLabel(i < 0 ? (this.kayak ? 'Use factory finish' : 'Remove decal') : `Equip ${noun}`);
      this.action.setEnabled(true);
    } else if (state.money >= this.cost) {
      this.action.setLabel(`Buy for ${money(this.cost)}`);
      this.action.setEnabled(true);
    } else {
      this.action.setLabel(`Need ${money(this.cost - state.money)} more`);
      this.action.setEnabled(false);
    }
  }

  private act(): void {
    const i = this.selected;
    const label = this.rows.find((r) => r.index === i)?.label ?? '';
    if (!this.owned(i)) {
      if (state.money < this.cost) return;
      state.money -= this.cost;
      if (this.kayak) state.boatCosmetics.ownedPaints.push(i);
      else state.decalsFor(this.level).owned.push(i);
      audio.coin();
      this.say(`Bought ${label}`);
    } else {
      this.say(i < 0 ? (this.kayak ? 'Back to the factory finish' : 'Decal removed') : `${label} equipped`);
    }
    if (this.kayak) state.boatCosmetics.paint = i;
    else state.decalsFor(this.level).active = i;
    SaveSystem.save();
    this.refresh();
  }

  private setDecalColor(i: number): void {
    audio.click();
    state.decalsFor(this.level).color = i;
    SaveSystem.save();
    this.refresh();
  }

  private say(s: string): void { this.toast.setText(s); this.toastT = 2.2; }

  private leave(): void { SaveSystem.save(); goTo(this, this.data0.returnTo ?? 'UpgradeShop'); }

  // ------------------------------------------------------------------ art

  /** Full-size rival stickers earned so far, like a shelf of trophies. */
  private stickerShelf(x: number, y: number): void {
    const got = [...new Set(state.rivalsPassed)].sort((a, b) => a - b);
    if (!got.length) {
      text(this, x, y + 1, 'Beat a rival to earn a cooler sticker.', { color: GLASS.navySoft });
      return;
    }
    got.forEach((r, i) => this.add.image(x + i * 12, y, stickerTexture(this, r)).setOrigin(0));
    text(this, x + got.length * 12 + 4, y + 1, `${got.length} of ${RIVALS.length} rival stickers`, { color: GLASS.navySoft });
  }

  /** Harbor at golden hour: Seongsan Ilchulbong on the horizon, a red lighthouse on the breakwater. */
  private ensureBackdrop(): void {
    if (this.textures.exists('boatcust-bg')) return;
    const { w, h } = WIN;
    const tex = this.textures.createCanvas('boatcust-bg', w, h)!;
    const ctx = tex.getContext();
    ditherGradient(ctx, 0, 0, w, WATER_Y, [0x2a2a6a, 0x5a4f8a, 0xe08a6a, 0xf8d488], 9);
    // Sun low over the cone
    ctx.fillStyle = css(rgb(0xfff2c0));
    for (let yy = -7; yy <= 7; yy++) { const hw = Math.round(Math.sqrt(49 - yy * yy)); ctx.fillRect(58 - hw, WATER_Y - 20 + yy, hw * 2, 1); }
    // Seongsan Ilchulbong: a flat-topped tuff cone with a ridged rim.
    silhouette(ctx, 0, 120, WATER_Y, (x) => {
      const d = Math.abs(x - 46);
      const cone = d < 24 ? 26 - Math.max(0, d - 16) * 1.1 + (d < 16 ? (d % 5 === 0 ? 1 : 0) : 0) : Math.max(0, 9 - (d - 24) * 0.35);
      return Math.max(cone, x < 6 ? 10 : 0);
    }, css(rgb(0x3a3058)));
    silhouette(ctx, 0, 120, WATER_Y, (x) => { const d = Math.abs(x - 46); return d < 22 ? 4 + (22 - d) * 0.25 : 2; }, css(rgb(0x2a2448)));
    // Basalt breakwater and lighthouse on the right.
    silhouette(ctx, 150, w, WATER_Y, (x) => 6 + ((x * 7) % 3 === 0 ? 1 : 0), css(rgb(0x231e30)));
    const lx = 196;
    for (let yy = 0; yy < 24; yy++) {
      const band = Math.floor(yy / 4) % 2 === 0;
      ctx.fillStyle = css(rgb(band ? 0xe0503a : 0xeaf4ef));
      const half = 3 + Math.floor(yy / 8);
      ctx.fillRect(lx - half, WATER_Y - 30 + yy, half * 2, 1);
    }
    ctx.fillStyle = css(rgb(0x141020)); ctx.fillRect(lx - 4, WATER_Y - 35, 8, 5);
    ctx.fillStyle = css(rgb(0xffe08a)); ctx.fillRect(lx - 2, WATER_Y - 34, 4, 3);
    ctx.fillStyle = css(rgb(0x141020)); ctx.fillRect(lx - 3, WATER_Y - 37, 6, 2);
    // Water: turquoise into deep teal, dithered, with horizon sparkle.
    const top = rgb(0x5fd6c8), deep = rgb(0x1d4a6a);
    const img = ctx.createImageData(w, h - WATER_Y);
    for (let yy = 0; yy < h - WATER_Y; yy++) {
      const f = yy / (h - WATER_Y - 1);
      for (let xx = 0; xx < w; xx++) {
        const lvl = Math.min(4, Math.floor(f * 4 + bayer(xx, yy)));
        const c = lerpRGB(top, deep, lvl / 4);
        const k = (yy * w + xx) * 4;
        img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, WATER_Y);
    ctx.fillStyle = css(rgb(0xf8d488));
    for (let xx = 30; xx < 90; xx += 3) ctx.fillRect(xx + ((xx * 13) % 5), WATER_Y + 2 + ((xx * 7) % 4), 2, 1);
    tex.refresh();
  }
}
