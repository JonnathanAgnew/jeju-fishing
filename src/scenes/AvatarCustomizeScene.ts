// Avatar customization: body, hairstyle, hair color, skin, outfit, top/bottom colors.
// Left: a big live preview, standing on the pier at sunset in 3D or on a basalt dock at dawn in 2D Lite. Right: three tabs (Body, Hair, Outfit)
// with picture cards and color swatches. Edits a copy; only "Set sail"/"Save look" commits it.
import Phaser from 'phaser';
import { COPY } from '../config/copy';
import { CLOTH_COLORS, HAIR_COLORS, HAIRSTYLES, OUTFITS, SKIN_TONES, type BodyType } from '../config/avatarData';
import { GAME_HEIGHT, GAME_WIDTH, GLASS, PALETTE } from '../config/gameConfig';
import { attachBackdrop, backdropModule, captureArt, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { PierSet } from '../render3d/ScreenBackdrops3D';
import type { PierState } from '../render3d/screens/pier';
import { state, type AvatarSettings } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { fisherReady } from '../systems/Cutscene';
import { audio } from '../systems/AudioManager';
import { bayer, css, ditherGradient, rgb } from '../ui/art';
import { avatarId, ensureAvatar, makeAvatar, playAvatar } from '../ui/avatarArt';
import { harborBackdrop, windowFrame } from '../ui/gearPreview';
import { frostBehind, light, Shimmer, uiFont, vignette, warmCard } from '../ui/screens/shine';
import { asHud } from '../ui/hud';
import { device, onAction, setSteps, type ActionEvent } from '../ui/actions';
import { padSpots } from '../ui/dom/padHints';
import { onPrompts, promptWord } from '../ui/dom/prompts';
import { button, glassPanel, goTo, text, type Button } from '../ui/widgets';

const PIER_3D = backdropModule<PierState>(() => import('../render3d/ScreenBackdrops3D').then((m) => m.PierSet));

export interface AvatarCustomizeData { returnTo: string; returnData?: object; newGame?: boolean; }

const SOFT = 0xe2cdb8; // secondary type on warm glass
type Tab = 'body' | 'hair' | 'outfit';
const TABS: { id: Tab; label: string }[] = [{ id: 'body', label: 'Body' }, { id: 'hair', label: 'Hair' }, { id: 'outfit', label: 'Outfit' }];

// Layout (480x270).
const STAGE = { x: 12, y: 30, w: 152, h: 206 };
const PANEL = { x: 172, y: 30, w: 296, h: 206 };
const CX = PANEL.x + 8; // content left edge
const PREVIEW_SCALE = 5;
// The footer: the way out at the bottom left, the main button at the bottom right, Randomize next to the way out.
const FOOT = { y: 244, h: 18, back: { x: STAGE.x, w: 84 }, random: { x: STAGE.x + 90, w: 66 }, main: { x: PANEL.x + PANEL.w - 104, w: 104 } };
// A tab's number sits on a little key of its own, this far from the word.
const TAB = { w: 64, h: 16, cap: 9, gap: 4 };

const STAGE_KEY = 'customize-stage';

export class AvatarCustomizeScene extends Phaser.Scene {
  private data0: AvatarCustomizeData = {} as AvatarCustomizeData;
  private edit: AvatarSettings = { ...state.avatar };
  private tab: Tab = 'body';
  private preview!: Phaser.GameObjects.Sprite;
  private mini!: Phaser.GameObjects.Sprite;
  private content!: Phaser.GameObjects.Container;
  private tabButtons: Button[] = [];
  private tabCaps: { word: Phaser.GameObjects.Text; cap: Phaser.GameObjects.Container }[] = [];
  private preexisting = new Set<string>();
  private backdrop: BackdropHandle<PierState, PierSet> | null = null;
  private shimmer: Shimmer | null = null;
  private signs!: ReturnType<typeof padSpots>;

  constructor() { super('AvatarCustomize'); }

  init(data: AvatarCustomizeData): void {
    this.data0 = data ?? ({} as AvatarCustomizeData);
    this.edit = { ...state.avatar };
    this.tab = 'body';
    this.tabButtons = []; this.tabCaps = [];
  }

  create(): void {
    this.cameras.main.fadeIn(260, 23, 20, 28);
    this.preexisting = new Set(this.textures.getTextureKeys().filter((k) => k.startsWith('avatar-')));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());

    const { x, y, w, h } = PANEL;
    // Everything the 3D pier replaces: the harbor, the preview's window and the figure in it.
    const art = captureArt(this, () => {
      harborBackdrop(this);
      this.add.graphics().fillStyle(0x140e28, 0.42).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      light(this, 330, 90, 240, 0xff9a60, 0.3); vignette(this, 0.6);
      this.buildStage();
    }).objects;
    const solid = warmCard(this, x, y, w, h, 12, 'rgba(26,24,42,0.8)'), clear = warmCard(this, x, y, w, h, 12, 'rgba(20,24,40,0.5)').setVisible(false);
    const frost = frostBehind(this, [[x, y, w, h, 12]]);
    const g = asHud(this.add.graphics());

    const newGame = !!this.data0.newGame;
    text(this, 12, 6, newGame ? 'Create your fisher' : 'Your fisher', { scale: 2, color: 0xfff0da }).setName('title');
    text(this, PANEL.x + PANEL.w, 12, newGame ? 'Change it later at the harbor.' : 'Your look follows you everywhere.',
      { color: GLASS.ink, origin: [1, 0] });
    g.fillStyle(0x000000, 0.25).fillRect(PANEL.x + 8, PANEL.y + 25.5, PANEL.w - 16, 0.5);
    g.fillStyle(0xffd8a0, 0.28).fillRect(PANEL.x + 8, PANEL.y + 26, PANEL.w - 16, 0.5);

    TABS.forEach((t, i) => {
      const b = button(this, CX + i * 70, PANEL.y + 5, TAB.w, TAB.h, t.label, () => this.setTab(t.id), { variant: 'glass' });
      const cap = asHud(this.add.container(0, TAB.h / 2, [
        this.add.graphics().fillStyle(0xfff0da, 1).fillRoundedRect(0, -TAB.cap / 2, TAB.cap, TAB.cap, 2.5),
        text(this, TAB.cap / 2, 0, String(i + 1), { color: GLASS.navy, origin: [0.5, 0.5], shadow: false, scale: 0.85 }),
      ]));
      const word = b.container.list.find((o): o is Phaser.GameObjects.Text => o instanceof Phaser.GameObjects.Text)!;
      b.container.addAt(cap, b.container.getIndex(word));
      this.tabButtons.push(b);
      this.tabCaps.push({ word, cap });
    });

    this.content = asHud(this.add.container(0, 0));

    // A new game has nowhere to go back to, so that corner stays empty.
    if (!newGame) button(this, FOOT.back.x, FOOT.y, FOOT.back.w, FOOT.h, this.data0.returnTo === 'UpgradeShop' ? COPY.toHarbor : 'Back', () => this.cancel(), { variant: 'glass' }).container.setName('foot-back');
    button(this, FOOT.random.x, FOOT.y, FOOT.random.w, FOOT.h, 'Randomize', () => this.randomize(), { variant: 'glass' });
    const hint = text(this, PANEL.x + 4, FOOT.y + 4, '', { color: GLASS.white });
    button(this, FOOT.main.x, FOOT.y, FOOT.main.w, FOOT.h, newGame ? 'Set sail' : 'Save look', () => this.confirm(), { variant: 'primary' }).container.setName('foot-main');

    this.signs = padSpots(this, 'nautical');
    setSteps(this, () => (this.input.enabled ? 'avatar.look' : null));
    onAction(this, (e) => { if (e.down) this.act(e); });
    this.children.list.forEach((o) => uiFont(o, o.name === 'title'));
    onPrompts(this, () => { hint.setText(device.now === 'pad' ? 'The D-pad changes your look' : `Arrows change, ${promptWord('avatar.look/tab')} switch tabs`); this.placeTabs(); });
    this.refresh();
    this.backdrop = attachBackdrop<PierState, PierSet>(this, {
      module: PIER_3D,
      state: () => ({ mode: 'avatar', lanterns: state.keepsakes.lanterns, avatar: this.edit }),
      on3d: (on) => { showArt(this, art, !on); solid.setVisible(!on); clear.setVisible(on); frost.show(on); },
    });
  }

  update(_t: number, dms: number): void { if (!this.backdrop?.active) this.shimmer?.update(Math.min(dms, 100) / 1000); }

  // ---------------- stage ----------------

  /** 2D Lite: the preview's window on a dawn dock. */
  private buildStage(): void {
    const { x, y, w, h } = STAGE;
    if (!this.textures.exists(STAGE_KEY)) this.paintStage(w - 2, h - 2);
    warmCard(this, x - 4, y - 4, w + 8, h + 8, 12, 'rgba(26,24,42,0.8)');
    this.add.image(x + 1, y + 1, STAGE_KEY).setOrigin(0);
    this.shimmer = new Shimmer(this, { x: x + 113, top: y + 105, bottom: y + h - 28, color: 0xfff0c0, swell: 0xd8fff4, k: 0.7, width: 0 });
    this.shimmer.g.setMask(this.make.graphics({}, false).fillRect(x + 1, y + 1, w - 2, h - 2).createGeometryMask());
    light(this, x + 113, y + 95, 46, 0xffc070, 0.55);
    windowFrame(this.add.graphics().setDepth(1), x + 1, y + 1, w - 2, h - 2, 8);
    const floor = y + h - 16;
    this.add.ellipse(x + w / 2 - 6, floor, 84, 9, 0x0c0814, 0.45);
    this.preview = makeAvatar(this, x + w / 2 - 6, floor, { settings: this.edit, scale: PREVIEW_SCALE });
    // The same look at true size, the way it appears in the boat and at the grill.
    this.mini = makeAvatar(this, x + w - 16, floor + 2, { settings: this.edit });
    text(this, x + w - 16, floor + 5, '1×', { color: GLASS.white, origin: [0.5, 0] });
  }

  /** Dawn over the harbor: dithered sky, Seongsan on the horizon, glittering sea, a basalt dock. */
  private paintStage(w: number, h: number): void {
    const tex = this.textures.createCanvas(STAGE_KEY, w, h)!;
    const ctx = tex.getContext();
    const horizon = 104;
    ditherGradient(ctx, 0, 0, w, horizon, [0x24346e, 0x3f6fa8, 0x8cc4d0, 0xf4dca0, 0xf6b86a], 12);
    // Low sun and Seongsan Ilchulbong's flat crater rim.
    for (let yy = -11; yy <= 11; yy++) for (let xx = -11; xx <= 11; xx++) {
      const d = xx * xx + yy * yy;
      if (d <= 121 && horizon - 10 + yy < horizon) { ctx.fillStyle = d < 70 ? '#fff6d8' : '#ffe08a'; ctx.fillRect(112 + xx, horizon - 10 + yy, 1, 1); }
    }
    ctx.fillStyle = css(rgb(0x4a3a5a));
    for (let xx = 4; xx < 70; xx++) {
      const d = Math.abs(xx - 36) / 32;
      const hh = Math.round(d < 0.45 ? 15 : 15 * Math.pow(1 - (d - 0.45) / 0.55, 0.7));
      if (hh > 0) ctx.fillRect(xx, horizon - hh, 1, hh);
    }
    const seaH = h - horizon;
    ditherGradient(ctx, 0, horizon, w, seaH, [0x6ad0c8, 0x3fc6c0, 0x2a8aa0, 0x1d4a7a], 7);
    ctx.fillStyle = '#fff2c0';
    for (let yy = horizon + 2; yy < horizon + 40; yy += 3) {
      const span = 3 + (yy - horizon) * 0.6;
      for (let xx = Math.floor(112 - span); xx < 112 + span; xx++) if (bayer(xx * 5, yy) < 0.18) ctx.fillRect(xx, yy, 2, 1);
    }
    ctx.fillStyle = 'rgba(234,244,239,0.55)';
    for (let yy = horizon + 8; yy < h - 30; yy += 9) for (let xx = (yy * 13) % 23; xx < w; xx += 23) ctx.fillRect(xx, yy, 5, 1);
    // Basalt dock: dark porous stone with a lit lip.
    const dockY = h - 28;
    ctx.fillStyle = css(rgb(PALETTE.basaltDark)); ctx.fillRect(0, dockY - 1, w, h - dockY + 1);
    ctx.fillStyle = css(rgb(PALETTE.basalt)); ctx.fillRect(0, dockY + 1, w, h - dockY - 1);
    ctx.fillStyle = css(rgb(0x6a6070)); ctx.fillRect(0, dockY, w, 1);
    ctx.fillStyle = css(rgb(PALETTE.basaltLight));
    for (let xx = 0; xx < w; xx += 19) ctx.fillRect(xx, dockY + 1, 1, h - dockY);
    ctx.fillStyle = css(rgb(PALETTE.basaltDark));
    for (let i = 0; i < 70; i++) {
      const px = Math.floor(bayer(i * 7, i * 3) * w + i * 37) % w;
      const py = dockY + 3 + ((i * 11) % (h - dockY - 4));
      ctx.fillRect(px, py, i % 3 ? 1 : 2, 1);
    }
    // A coiled mooring rope and a bollard give the dock a sense of scale.
    ctx.fillStyle = '#17141c'; ctx.fillRect(16, dockY - 9, 8, 9);
    ctx.fillStyle = '#4a4352'; ctx.fillRect(17, dockY - 8, 6, 8);
    ctx.fillStyle = '#6a6070'; ctx.fillRect(17, dockY - 8, 6, 1); ctx.fillRect(15, dockY - 10, 10, 2);
    ctx.fillStyle = '#17141c'; ctx.fillRect(15, dockY - 10, 10, 1);
    ctx.fillStyle = '#c8a070';
    for (const [rx, ry] of [[26, 0], [30, -1], [34, 0], [28, -2], [32, -2]]) ctx.fillRect(rx, dockY + ry - 1, 4, 1);
    tex.refresh();
  }

  // ---------------- state changes ----------------

  private set(patch: Partial<AvatarSettings>): void {
    this.edit = { ...this.edit, ...patch };
    this.refresh();
  }

  private setTab(t: Tab): void {
    if (this.tab === t) return;
    this.tab = t;
    this.refresh();
  }

  /** The number keys mean nothing with a gamepad in hand, so the words stand alone then. */
  private placeTabs(): void {
    const keys = device.now !== 'pad';
    for (const { word, cap } of this.tabCaps) {
      const lead = keys ? TAB.cap + TAB.gap : 0, left = (TAB.w - lead - word.displayWidth) / 2;
      cap.setVisible(keys).setX(left);
      word.setX(left + lead + word.displayWidth / 2);
    }
  }

  private refresh(): void {
    playAvatar(this.preview, 'idle', this.edit);
    playAvatar(this.mini, 'idle', this.edit);
    this.backdrop?.sync();
    this.tabButtons.forEach((b, i) => b.setSelected(TABS[i].id === this.tab));
    this.content.removeAll(true);
    if (this.tab === 'body') this.buildBody();
    else if (this.tab === 'hair') this.buildHair();
    else this.buildOutfit();
    uiFont(this.content);
    this.showSigns();
  }

  private randomize(): void {
    const r = (n: number) => Math.floor(Math.random() * n);
    const top = r(CLOTH_COLORS.length);
    let bottom = r(CLOTH_COLORS.length - 1);
    if (bottom >= top) bottom++;
    this.set({ body: Math.random() < 0.5 ? 'male' : 'female', hair: r(10), hairColor: r(HAIR_COLORS.length), skin: r(SKIN_TONES.length), outfit: r(OUTFITS.length), top, bottom });
  }

  private confirm(): void {
    state.avatar = { ...this.edit };
    if (this.data0.newGame) fisherReady(state);
    SaveSystem.save();
    goTo(this, this.data0.returnTo ?? 'Title', this.data0.returnData);
  }

  private cancel(): void {
    goTo(this, this.data0.returnTo ?? 'Title', this.data0.returnData);
  }

  /** The gamepad's buttons, on the corners of what they press. */
  private showSigns(): void {
    this.signs.show([
      ['avatar.look/tabPrev', CX - 1, PANEL.y + 6], ['avatar.look/tabNext', CX + 2 * 70 + 65, PANEL.y + 6],
      ['avatar.look/random', FOOT.random.x + 1, FOOT.y + 2], ['avatar.look/done', FOOT.main.x + 1, FOOT.y + 2],
      ...(this.data0.newGame ? [] : [['avatar.look/back', FOOT.back.x + 1, FOOT.y + 2] as const]),
      ...(this.tab === 'outfit' ? [['avatar.look/bottom', PANEL.x + PANEL.w - 8, PANEL.y + 34 + 134] as const] : []),
    ] as Parameters<typeof this.signs.show>[0]);
  }

  private act(e: ActionEvent): void {
    // Held arrow keys take one step each, as a tap does.
    if (e.repeat && e.device === 'keys') return;
    const cycle = (v: number, n: number, d: number) => (v + d + n) % n;
    if (e.id === 'tab') { audio.click(); this.setTab(TABS[e.index % TABS.length].id); return; }
    if (e.id === 'tabNext' || e.id === 'tabPrev') {
      e.prevent();
      audio.click();
      const i = TABS.findIndex((t) => t.id === this.tab);
      this.setTab(TABS[cycle(i, TABS.length, e.id === 'tabPrev' || e.shift ? -1 : 1)].id);
      return;
    }
    if (e.id === 'done') { this.confirm(); return; }
    if (e.id === 'back') { if (!this.data0.newGame) this.cancel(); return; }
    if (e.id === 'random') { audio.click(); this.randomize(); return; }
    const a = this.edit;
    if (e.id === 'bottom') { if (this.tab === 'outfit') { audio.click(); this.set({ bottom: cycle(a.bottom, CLOTH_COLORS.length, 1) }); } return; }
    const dx = e.id === 'right' ? 1 : e.id === 'left' ? -1 : 0;
    const dy = e.id === 'down' ? 1 : e.id === 'up' ? -1 : 0;
    if (!dx && !dy) return;
    e.prevent();
    audio.click();
    if (this.tab === 'body') {
      if (dx) this.set({ body: a.body === 'male' ? 'female' : 'male' });
      else this.set({ skin: cycle(a.skin, SKIN_TONES.length, dy) });
    } else if (this.tab === 'hair') {
      if (dx) this.set({ hair: cycle(a.hair, 10, dx) });
      else this.set({ hairColor: cycle(a.hairColor, HAIR_COLORS.length, dy) });
    } else {
      if (dx) this.set({ outfit: cycle(a.outfit, OUTFITS.length, dx) });
      else this.set({ top: cycle(a.top, CLOTH_COLORS.length, dy) });
    }
  }

  // ---------------- tab content ----------------

  private label(x: number, y: number, name: string, value: string): void {
    const a = text(this, x, y, name, { color: SOFT });
    const b = text(this, x + a.width + 6, y, value, { color: GLASS.ink, bold: true });
    this.content.add([a, b]);
  }

  /** A clickable glass card holding a picture: bright with a teal ring when selected, sky on hover. */
  private card(x: number, y: number, w: number, h: number, selected: boolean, onClick: () => void,
    fill: (c: Phaser.GameObjects.Container) => void): void {
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    const draw = (hover: boolean) => {
      g.clear();
      if (selected) {
        glassPanel(g, 0, 0, w, h, { radius: 7, tone: 'slate', fill: 0x24707a });
        g.lineStyle(1.5, GLASS.tealHi, 1).strokeRoundedRect(0, 0, w, h, 7);
      } else if (hover) {
        glassPanel(g, 0, 0, w, h, { radius: 7, tone: 'slate', shadow: false });
      } else {
        g.fillStyle(0xffffff, 0.04).fillRoundedRect(0, 0, w, h, 7);
        g.lineStyle(0.5, 0xffd8a0, 0.3).strokeRoundedRect(0, 0, w, h, 7);
      }
    };
    draw(false);
    c.add(g);
    fill(c);
    const zone = this.add.zone(w / 2, h / 2, w, h).setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => draw(true));
    zone.on('pointerout', () => draw(false));
    zone.on('pointerdown', () => { audio.click(); onClick(); });
    c.add(zone);
    this.content.add(c);
  }

  /** Color chip: a rounded bevel of the color itself, ringed in teal when selected. */
  private swatch(x: number, y: number, w: number, h: number, color: number, selected: boolean, onClick: () => void): void {
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    const draw = (hover: boolean) => {
      g.clear();
      const r = Math.min(4, h / 2);
      if (selected) g.lineStyle(1.5, GLASS.tealHi, 1).strokeRoundedRect(-2.5, -2.5, w + 5, h + 5, r + 2);
      else if (hover) g.lineStyle(1, GLASS.edge, 1).strokeRoundedRect(-2, -2, w + 4, h + 4, r + 2);
      g.fillStyle(GLASS.shadow, 0.2).fillRoundedRect(0, 1, w, h, r);
      g.fillStyle(color).fillRoundedRect(0, 0, w, h, r);
      g.fillStyle(0xffffff, 0.3).fillRoundedRect(0.5, 0.5, w - 1, h * 0.45, { tl: r, tr: r, bl: 0, br: 0 });
      g.lineStyle(0.5, GLASS.navy, 0.45).strokeRoundedRect(0, 0, w, h, r);
      if (selected) g.fillStyle(0xffffff).fillCircle(w / 2, h / 2, 2).lineStyle(0.5, GLASS.navy, 0.8).strokeCircle(w / 2, h / 2, 2);
    };
    draw(false);
    const zone = this.add.zone(w / 2, h / 2, w + 2, h + 2).setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => draw(true));
    zone.on('pointerout', () => draw(false));
    zone.on('pointerdown', () => { audio.click(); onClick(); });
    c.add([g, zone]);
    this.content.add(c);
  }

  /** Full-body thumbnail of a look (first idle frame, no animation). */
  private figure(c: Phaser.GameObjects.Container, x: number, y: number, look: AvatarSettings, scale: number): void {
    const keys = ensureAvatar(this, look);
    c.add(this.add.image(x, y, keys.texture, 0).setOrigin(0.5, 1).setScale(scale));
  }

  private buildBody(): void {
    const a = this.edit;
    const top = PANEL.y + 34;
    this.label(CX, top, 'Body', a.body === 'male' ? 'Male' : 'Female');
    (['male', 'female'] as BodyType[]).forEach((body, i) => {
      const x = CX + i * 86;
      this.card(x, top + 14, 80, 128, a.body === body, () => this.set({ body }), (c) => {
        this.figure(c, 40, 110, { ...a, body }, 3);
        c.add(text(this, 40, 114, body === 'male' ? 'Male' : 'Female', { origin: [0.5, 0], color: a.body === body ? 0x6fe0e8 : GLASS.ink, bold: a.body === body }));
      });
    });
    const sx = CX + 180;
    this.content.add(text(this, sx, top, 'Avatar color', { color: SOFT }));
    SKIN_TONES.forEach((s, i) => {
      this.swatch(sx + (i % 2) * 52, top + 18 + Math.floor(i / 2) * 26, 46, 18, s.color, a.skin === i, () => this.set({ skin: i }));
    });
    this.content.add(text(this, sx, top + 124, SKIN_TONES[a.skin].name, { color: GLASS.ink, bold: true }));
    this.content.add(text(this, CX, top + 152, 'Hairstyle and outfit carry over.', { color: SOFT }));
  }

  private buildHair(): void {
    const a = this.edit;
    const top = PANEL.y + 34;
    const cap = a.body === 'male' && a.hair === 9;
    this.label(CX, top, 'Hairstyle', HAIRSTYLES[a.body][a.hair]);
    for (let i = 0; i < 10; i++) {
      const x = CX + (i % 5) * 56, y = top + 13 + Math.floor(i / 5) * 56;
      this.card(x, y, 52, 52, a.hair === i, () => this.set({ hair: i }), (c) => {
        const keys = ensureAvatar(this, { ...a, hair: i });
        // Head crop: frame columns 4-19, rows 0-15, shown at 3x.
        const img = this.add.image(2 - 4 * 3, 2, keys.texture, 0).setOrigin(0).setScale(3).setCrop(4, 0, 16, 16);
        c.add(img);
      });
    }
    const cy = top + 128;
    this.label(CX, cy, cap ? 'Cap color' : 'Hair color', HAIR_COLORS[a.hairColor].name);
    HAIR_COLORS.forEach((hc, i) => this.swatch(CX + 1 + i * 35, cy + 14, 30, 14, hc.color, a.hairColor === i, () => this.set({ hairColor: i })));
  }

  private buildOutfit(): void {
    const a = this.edit;
    const top = PANEL.y + 34;
    const o = OUTFITS[a.outfit];
    this.label(CX, top, 'Outfit', o.name);
    OUTFITS.forEach((_, i) => {
      this.card(CX + i * 56, top + 13, 52, 74, a.outfit === i, () => this.set({ outfit: i }), (c) => this.figure(c, 26, 70, { ...a, outfit: i }, 2));
    });
    const row = (y: number, name: string, key: 'top' | 'bottom') => {
      this.label(CX, y, name, CLOTH_COLORS[a[key]].name);
      CLOTH_COLORS.forEach((cc, i) => this.swatch(CX + 1 + i * 28, y + 13, 24, 12, cc.color, a[key] === i, () => this.set({ [key]: i })));
    };
    row(top + 94, o.top, 'top');
    row(top + 128, o.bottom, 'bottom');
  }

  // ---------------- cleanup ----------------

  /** Drop the textures/animations of looks that were only tried on here. */
  private cleanup(): void {
    const keep = `avatar-${avatarId(state.avatar)}`;
    const textures = this.textures;
    const anims = this.anims;
    const stale = textures.getTextureKeys().filter((k) => k.startsWith('avatar-') && k !== keep && !this.preexisting.has(k));
    // Defer until this scene's display list has been torn down.
    window.setTimeout(() => {
      for (const k of stale) {
        for (const suffix of ['idle', 'walk', 'sit']) if (anims.exists(`${k}-${suffix}`)) anims.remove(`${k}-${suffix}`);
        if (textures.exists(k)) textures.remove(k);
      }
    }, 0);
  }
}
