// v0.4 "Pack the Cooler": a Dredge-style top-down crushed-ice grid packing minigame.
//
//   left    today's catch laid out on a wet wooden deck tray (Craving fish glow warm gold, Day 6+)
//   centre  the boat's open cooler (Lunchbox → Cold Hold) filled with glistening crushed ice
//   right   DOM Nautical Sea-Glass summary (src/ui/dom/coolerOverlay.ts): Est. Night Value, ice tiles
//           + Fresh-Packed status, Auto-Pack, Auto-Pack on arrival (Boat Lv.3+), Head to Beach Grill
//
// Drag a fish onto the ice, or carry it there with the gamepad's hand; R or right-click while dragging rotates it 90°. v0.5: fish still on the
// deck tray rotate too (R while hovering, right-click, or the little ↻ badge on each tray fish), and
// keep that orientation when you drag them onto the ice. A green outline shows a
// valid snap, red a blocked one (dropping there gives a gentle shake and the fish goes back). Drop a
// fish on the deck to unpack it. A Tier 1 fish dropped in the cat's bowl is his (src/ui/cat/bowlCat.ts). Fish left on the tray are released back to sea when you leave.
// Filling 100% of the usable ice tiles sets state.tightPack (+10% tips at tonight's Beach Grill).
import Phaser from 'phaser';
import { CRAVING_MULTIPLIER, fishTexture, speciesById } from '../config/fishData';
import { GAME_HEIGHT, GAME_WIDTH, GLASS } from '../config/gameConfig';
import { COOLER_TUNING, SHAPES, SPECIES_SHAPE, SPRITE_BOX, TIER_SHAPE, TIER_TINT, coolerGrid, type CoolerGrid, type ShapeId } from '../config/coolerData';
import { attachBackdrop, backdropModule, showArt } from '../render3d/backdrop';
import type { DeckState } from '../render3d/screens/tops';
import { state, type CaughtFish } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { autoPack, cellsSize, rotateCells, shapeCells, type Cell } from '../systems/CoolerPacker';
import { CoolerOverlay } from '../ui/dom/coolerOverlay';
import { currentBoatLook, hullColorOf, hullSideOf } from '../ui/boatArt';
import { BowlCat, offer, REFUSAL } from '../ui/cat/bowlCat';
import { light, uiFont } from '../ui/screens/shine';
import { asHud } from '../ui/hud';
import { device, isHeld, onAction, padStick, setSteps, sheetOpen } from '../ui/actions';
import { onPrompts, promptWord } from '../ui/dom/prompts';
import { goTo, money, text } from '../ui/widgets';

const DECK_3D = backdropModule<DeckState>(() => import('../render3d/ScreenBackdrops3D').then((m) => m.DeckSet));

// ---------- Layout (world units; the DOM panel covers x ≥ 338) ----------
const TRAY = { x: 8, y: 22, w: 142, h: 228 };
const TRAY_IN = { x: TRAY.x + 7, y: TRAY.y + 7, w: TRAY.w - 14, h: TRAY.h - 14 };
const AREA = { x: 154, y: 6, w: 180, h: 244 };
const OUTLINE = 0x1b1410;
const DEPTH = { tray: 10, packed: 20, lifted: 50, ghost: 55, fx: 60, tip: 70 };

const shade = (c: number, t: number) => {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(t >= 0 ? v + (255 - v) * t : v * (1 + t))));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};
const css = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
const half = (v: number) => Math.max(0.5, Math.floor(v * 2) / 2); // 0.5 world px = 1 canvas px: crisp

interface Piece {
  f: CaughtFish;
  shape: ShapeId;
  base: Cell[];
  rot: number;
  cells: Cell[];
  value: number;
  craving: boolean;
  at: { x: number; y: number } | null; // grid cell of the shape's origin when packed
  c: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Graphics;
  g: Phaser.GameObjects.Graphics;
  img: Phaser.GameObjects.Image;
  rotBtn: Phaser.GameObjects.Graphics; // v0.5 ↻ badge, shown while the fish sits on the deck tray
  size: number; // px per tile as currently drawn
}

const ROT_BTN_R = 4.5; // world px

interface Drag {
  p: Piece;
  gx: number; gy: number; // grab point in tiles, relative to the shape origin
  from: { at: { x: number; y: number } | null; rot: number };
  snap: { x: number; y: number; ok: boolean; over: boolean } | null;
  wx: number; wy: number; // last pointer position (world)
}

export class CoolerSelectScene extends Phaser.Scene {
  private grid!: CoolerGrid;
  private cs = 20; // px per ice tile
  private gx0 = 0; // grid origin (world)
  private gy0 = 0;
  private box = { x: 0, y: 0, w: 0, h: 0 }; // cooler shell rect (drop target)
  private shell = { x: 0, y: 0, w: 0, h: 0 }; // the shell itself, without lid or slack
  private usable = 0;
  private occ: (number | null)[] = []; // piece index per tile, -1 = ice pack
  private pieces: Piece[] = [];
  private drag: Drag | null = null;
  private busy = false;
  private ghost!: Phaser.GameObjects.Graphics;
  private tip!: Phaser.GameObjects.Container;
  private tipBg!: Phaser.GameObjects.Graphics;
  private tipText!: Phaser.GameObjects.Text;
  private trayLabel!: Phaser.GameObjects.Text;
  private sparks: { img: Phaser.GameObjects.Image; t: number; speed: number }[] = [];
  private glowT = 0;
  private shake: { p: Piece; t: number; x: number } | null = null;
  private wasTight = false;
  private confirmEmpty = false;
  private ui!: CoolerOverlay;
  private bowl!: BowlCat;
  private hovered: Piece | null = null; // piece under the pointer (R rotates it)

  /** Where the gamepad's hand is (world). It follows the mouse too, so changing devices never makes it jump. */
  private hand = { x: 0, y: 0 };
  private glide = 0; // s the D-pad has been held

  constructor() { super('CoolerSelect'); }

  create(): void {
    this.cameras.main.fadeIn(250, 23, 20, 28);
    this.pieces = [];
    this.drag = null;
    this.busy = false;
    this.sparks = [];
    this.shake = null;
    this.wasTight = false;
    this.confirmEmpty = false;
    // Last night's leftovers go before a new catch is packed, so the bowl only sees today's.
    state.cooler = [];

    this.grid = coolerGrid(state.boatLevel);
    const { cols, rows } = this.grid;
    this.cs = Math.max(12, Math.min(COOLER_TUNING.maxCell, Math.floor((AREA.w - 22) / cols), Math.floor((AREA.h - 70) / rows)));
    const W = cols * this.cs, H = rows * this.cs;
    this.gx0 = Math.round(AREA.x + (AREA.w - W) / 2);
    this.gy0 = Math.round(AREA.y + (AREA.h - H) / 2 + 6);
    this.occ = Array(cols * rows).fill(null);
    for (const [x, y] of this.grid.blocked) this.occ[y * cols + x] = -1;
    this.usable = this.occ.filter((o) => o === null).length;

    const deck = this.drawDeck();
    this.drawCooler();
    // In 3D the deck, the tray and the cooler's sides are solid; the ice, grid and fish stay here.
    attachBackdrop<DeckState>(this, {
      module: DECK_3D,
      state: () => ({ rail: hullColorOf(currentBoatLook()), side: hullSideOf(currentBoatLook()), box: this.shell, body: this.grid.shell.body, rim: this.grid.shell.rim, tray: TRAY }),
      on3d: (on) => showArt(this, deck, !on),
    });
    this.ghost = asHud(this.add.graphics().setDepth(DEPTH.ghost));
    this.bowl = new BowlCat(this, this.shell.y + this.shell.h + 2);

    this.trayLabel = uiFont(text(this, TRAY.x + 4, 8, '', { color: 0xfff0da, bold: true }));
    const mouseHint = 'Drag fish onto the ice, or a Tier 1 into the cat’s bowl  ·  R or ↻ rotates  ·  drop on the deck to unpack';
    const hint = text(this, AREA.x + AREA.w / 2 - 4, 258, mouseHint, { color: GLASS.inkSoft, origin: [0.5, 0.5], scale: 0.82 });
    uiFont(hint).setX(Math.round((TRAY.x + AREA.x + AREA.w) / 2));
    const hw = Math.ceil(hint.width) + 14;
    asHud(this.add.graphics().fillStyle(GLASS.night, 0.62).fillRoundedRect(hint.x - hw / 2, hint.y - 6, hw, 12, 6).setDepth(4));
    hint.setDepth(5);
    const button = (id: 'grab' | 'rotate' | 'putBack') => promptWord(`cooler.pack/${id}`);
    onPrompts(this, () => hint.setText(device.now === 'pad'
      ? `${button('grab')} picks up and places  ·  ${button('rotate')} rotates  ·  ${button('putBack')} puts back  ·  the cat takes Tier 1 fish` : mouseHint));

    // Pieces: today's catch, best first.
    const caught = [...state.caught].sort((a, b) => b.tier - a.tier || a.species.localeCompare(b.species) || a.id - b.id);
    caught.forEach((f) => this.pieces.push(this.makePiece(f)));
    this.layoutTray(false);

    // Hover tooltip.
    this.tipBg = this.add.graphics();
    this.tipText = text(this, 6, 3.5, '', { color: GLASS.ink, scale: 0.85 });
    this.tip = asHud(this.add.container(0, 0, [this.tipBg, this.tipText]).setDepth(DEPTH.tip).setVisible(false));

    onPrompts(this, () => { if (this.tip.visible) this.hover(this.hand.x, this.hand.y); });

    this.ui = new CoolerOverlay(this, {
      day: state.day,
      boatName: state.boat.name,
      coolerName: this.grid.name,
      cravings: [...state.cravings].sort().map((t) => `Tier ${t}`),
      showAutoToggle: state.boatLevel >= 3,
      getAuto: () => state.autoPackOnArrival,
      setAuto: (v) => { state.autoPackOnArrival = v; SaveSystem.save(); audio.click(); },
      onAutoPack: () => this.runAutoPack(),
      onClear: () => this.unpackAll(),
      onLeave: () => this.leave(),
    });

    this.bindInput();
    this.refresh();
    const first = this.pieces.find((p) => p.c.x === TRAY_IN.x && p.c.y === TRAY_IN.y);
    this.hand = { x: TRAY_IN.x + (first ? cellsSize(first.cells).w * first.size : 40) / 2, y: TRAY_IN.y + (first?.size ?? 40) / 2 };
    this.glide = 0;
    if (state.boatLevel >= 3 && state.autoPackOnArrival && this.pieces.length) this.time.delayedCall(420, () => this.runAutoPack());
  }

  // ---------------------------------------------------------------- art

  private canvasTexture(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): string {
    if (this.textures.exists(key)) return key;
    const tex = this.textures.createCanvas(key, w, h)!;
    draw(tex.getContext());
    tex.refresh();
    return key;
  }

  /** Golden-hour teak deck + the wet wooden catch tray. */
  private drawDeck(): Phaser.GameObjects.GameObject[] {
    const key = this.canvasTexture('cooler-deck', GAME_WIDTH, GAME_HEIGHT, (ctx) => {
      const rnd = new Phaser.Math.RandomDataGenerator(['deck']);
      const woods = [0xa8703e, 0x9c6636, 0xb07a44, 0x94602f, 0xa46a3a];
      const ph = 11;
      for (let row = 0, y = 0; y < GAME_HEIGHT; row++, y += ph) {
        let x = -rnd.between(0, 120);
        while (x < GAME_WIDTH) {
          const len = rnd.between(90, 170);
          const c = woods[rnd.between(0, woods.length - 1)];
          ctx.fillStyle = css(c); ctx.fillRect(x, y, len, ph);
          ctx.fillStyle = css(shade(c, 0.22)); ctx.fillRect(x, y, len, 1);
          ctx.fillStyle = css(shade(c, -0.18)); ctx.fillRect(x, y + ph - 2, len, 1);
          for (let k = 0; k < len / 9; k++) { // grain streaks
            ctx.fillStyle = css(shade(c, rnd.frac() < 0.5 ? -0.12 : 0.08));
            ctx.fillRect(x + rnd.between(0, len), y + rnd.between(2, ph - 3), rnd.between(4, 16), 1);
          }
          ctx.fillStyle = css(0x3e2412); ctx.fillRect(x + len - 1, y, 1, ph); // butt joint
          ctx.fillStyle = css(0x5a3a22); ctx.fillRect(x + len - 4, y + 3, 1, 1); ctx.fillRect(x + len - 4, y + ph - 4, 1, 1);
          x += len;
        }
        ctx.fillStyle = css(0x3e2412); ctx.fillRect(0, y + ph - 1, GAME_WIDTH, 1); // seam
      }
      // Warm low sun from the top-left, a soft vignette.
      const sun = ctx.createRadialGradient(60, -40, 10, 60, -40, 420);
      sun.addColorStop(0, 'rgba(255,206,130,0.28)'); sun.addColorStop(1, 'rgba(255,206,130,0)');
      ctx.fillStyle = sun; ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      const vig = ctx.createRadialGradient(240, 135, 120, 240, 135, 300);
      vig.addColorStop(0, 'rgba(20,10,4,0)'); vig.addColorStop(1, 'rgba(20,10,4,0.42)');
      ctx.fillStyle = vig; ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      // Wet wooden tray: dark rim, slatted floor, puddles and droplets.
      const { x: tx, y: ty, w: tw, h: th } = TRAY;
      ctx.fillStyle = 'rgba(16,8,2,0.38)'; ctx.fillRect(tx - 1, ty + 3, tw + 2, th + 1);
      ctx.fillStyle = css(OUTLINE); ctx.fillRect(tx - 1, ty - 1, tw + 2, th + 2);
      ctx.fillStyle = css(0x7a4a26); ctx.fillRect(tx, ty, tw, th);
      ctx.fillStyle = css(0xa8703e); ctx.fillRect(tx, ty, tw, 1); ctx.fillRect(tx, ty, 1, th);
      ctx.fillStyle = css(0x4e2e16); ctx.fillRect(tx, ty + th - 2, tw, 2); ctx.fillRect(tx + tw - 1, ty, 1, th);
      const ix = tx + 5, iy = ty + 5, iw = tw - 10, ih = th - 10;
      ctx.fillStyle = css(0x2a180c); ctx.fillRect(ix - 1, iy - 1, iw + 2, ih + 2);
      for (let sx = 0; sx < iw; sx += 11) {
        const c = (sx / 11) % 2 ? 0x4e301a : 0x553620;
        ctx.fillStyle = css(c); ctx.fillRect(ix + sx, iy, Math.min(10, iw - sx), ih);
        ctx.fillStyle = css(shade(c, 0.12)); ctx.fillRect(ix + sx, iy, 1, ih);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(ix, iy, iw, 2); ctx.fillRect(ix, iy, 2, ih); // rim shadow
      for (let k = 0; k < 9; k++) { // puddles
        ctx.fillStyle = 'rgba(160,214,236,0.13)';
        ctx.beginPath(); ctx.ellipse(ix + rnd.between(8, iw - 8), iy + rnd.between(8, ih - 8), rnd.between(6, 16), rnd.between(2, 5), 0, 0, Math.PI * 2); ctx.fill();
      }
      for (let k = 0; k < 40; k++) { // droplets
        const dx = ix + rnd.between(2, iw - 3), dy = iy + rnd.between(2, ih - 3);
        ctx.fillStyle = 'rgba(220,244,255,0.75)'; ctx.fillRect(dx, dy, 1, 1);
        ctx.fillStyle = 'rgba(30,16,6,0.4)'; ctx.fillRect(dx, dy + 1, 1, 1);
      }
      // A few splashes on the deck near the cooler.
      for (let k = 0; k < 26; k++) {
        const dx = rnd.between(150, 336), dy = rnd.between(10, 250);
        ctx.fillStyle = 'rgba(210,240,255,0.5)'; ctx.fillRect(dx, dy, 1, 1);
      }
    });
    // Low sun across the boards, and the lantern's warmth from the bow.
    return [this.add.image(0, 0, key).setOrigin(0), light(this, 20, 0, 260, 0xffb060, 0.34), light(this, 322, 238, 70, 0xff9a48, 0.4)];
  }

  /** The open cooler for this boat level: shell, hinged lid, crushed ice, ice packs, sparkles. */
  private drawCooler(): void {
    const { cols, rows, shell: sh, style, level } = this.grid;
    const cs = this.cs, W = cols * cs, H = rows * cs, gx = this.gx0, gy = this.gy0;
    const wall = style === 'lunchbox' ? 5 : style === 'hold' ? 8 : 7;
    const bx = gx - wall, by = gy - wall, bw = W + wall * 2, bh = H + wall * 2;
    const lidH = style === 'lunchbox' ? 8 : 10;
    this.shell = { x: bx, y: by, w: bw, h: bh };
    this.box = { x: bx - 6, y: by - lidH - 4, w: bw + 12, h: bh + lidH + 10 };
    const g = this.add.graphics().setDepth(1);

    // Ground shadow.
    g.fillStyle(0x140a04, 0.38).fillRoundedRect(bx - 2, by - lidH + 2, bw + 4, bh + lidH + 4, 5);

    // Hinged lid flipped open behind the box (we see its inside face).
    const lid = (lx: number, lw: number) => {
      const ly = by - lidH - 1;
      g.fillStyle(OUTLINE).fillRoundedRect(lx - 1, ly - 1, lw + 2, lidH + 3, 3);
      g.fillStyle(shade(sh.body, -0.08)).fillRoundedRect(lx, ly, lw, lidH + 1, 2);
      g.fillStyle(shade(sh.rim, -0.12)).fillRect(lx + 2, ly + 2, lw - 4, lidH - 3);
      g.fillStyle(shade(sh.rim, -0.3)).fillRect(lx + 2, ly + lidH - 2, lw - 4, 1);
      g.fillStyle(sh.hi).fillRect(lx + 2, ly, lw - 4, 1);
      if (style === 'freezer' || style === 'hold') {
        g.fillStyle(sh.trim).fillRect(lx + lw / 2 - 10, ly + 3, 20, 2);
      }
      if (style === 'hold') for (let k = lx + 4; k < lx + lw - 3; k += 8) g.fillStyle(shade(sh.lo, -0.2)).fillRect(k, ly + 1, 1, 1);
    };
    if (style === 'twin') { const hw = Math.floor(bw / 2) - 1; lid(bx + 1, hw - 1); lid(bx + bw - hw, hw - 1); }
    else lid(bx + 2, bw - 4);
    if (style === 'lunchbox') { // carry handle on the lid
      const hx = bx + bw / 2;
      g.fillStyle(OUTLINE).fillRect(hx - 9, by - lidH - 6, 18, 4);
      g.fillStyle(sh.trim).fillRect(hx - 8, by - lidH - 5, 16, 2);
      g.fillStyle(shade(sh.trim, 0.35)).fillRect(hx - 7, by - lidH - 5, 14, 1);
    }

    // Shell.
    g.fillStyle(OUTLINE).fillRoundedRect(bx - 1, by - 1, bw + 2, bh + 2, 4);
    g.fillStyle(sh.body).fillRoundedRect(bx, by, bw, bh, 3);
    g.fillStyle(sh.hi).fillRect(bx + 3, by, bw - 6, 1).fillRect(bx, by + 3, 1, bh - 6);
    g.fillStyle(sh.lo).fillRect(bx + 2, by + bh - 2, bw - 4, 2).fillRect(bx + bw - 1, by + 3, 1, bh - 6);
    // Opening: light rim, dark inner wall for depth.
    g.fillStyle(sh.rim).fillRect(gx - 2, gy - 2, W + 4, H + 4);
    g.fillStyle(shade(sh.lo, -0.35)).fillRect(gx - 1, gy - 1, W + 2, H + 2);

    // Style details on the walls.
    if (style === 'lunchbox') {
      g.fillStyle(OUTLINE).fillRect(bx + bw / 2 - 4, by + bh - 3, 8, 4);
      g.fillStyle(sh.trim).fillRect(bx + bw / 2 - 3, by + bh - 3, 6, 3);
    } else if (style === 'cooler' || style === 'twin') {
      for (const fx of style === 'twin' ? [0.25, 0.75] : [0.22, 0.78]) { // rubber T-latches on the front
        const lx = Math.round(bx + bw * fx);
        g.fillStyle(sh.trim).fillRect(lx - 3, by + bh - 4, 6, 2).fillRect(lx - 1, by + bh - 4, 2, 5);
      }
      for (const sx of [bx - 3, bx + bw + 1]) { // rope handles
        g.fillStyle(OUTLINE).fillRect(sx - 1 + (sx < bx ? 0 : 0), by + bh / 2 - 5, 3, 10);
        g.fillStyle(0xd8c090).fillRect(sx, by + bh / 2 - 4, 1, 8);
      }
      if (style === 'twin') g.fillStyle(sh.lo).fillRect(bx + Math.floor(bw / 2), by, 1, wall - 2).fillRect(bx + Math.floor(bw / 2), by + bh - wall + 2, 1, wall - 2);
    } else if (style === 'chest') {
      for (const [cx, cy] of [[bx, by], [bx + bw - 4, by], [bx, by + bh - 4], [bx + bw - 4, by + bh - 4]]) {
        g.fillStyle(sh.trim).fillRect(cx, cy, 4, 4);
        g.fillStyle(shade(sh.trim, 0.4)).fillRect(cx + 1, cy + 1, 1, 1);
      }
      g.fillStyle(OUTLINE).fillRect(bx + bw / 2 - 4, by + bh - 4, 8, 5);
      g.fillStyle(sh.trim).fillRect(bx + bw / 2 - 3, by + bh - 4, 6, 4);
      g.fillStyle(OUTLINE).fillRect(bx + bw / 2 - 0.5, by + bh - 3, 1, 2);
    } else if (style === 'freezer') {
      for (let k = 0; k < 5; k++) g.fillStyle(sh.lo).fillRect(bx + bw / 2 - 12 + k * 5, by + bh - 5, 3, 1);
      g.fillStyle(sh.trim).fillRect(bx + 4, by + bh - 4, 3, 2);
    } else if (style === 'hold') { // hazard stripes along the front and back walls
      for (let k = bx + 3; k < bx + bw - 3; k += 6) {
        g.fillStyle(sh.trim).fillRect(k, by + 2, 3, 2).fillRect(k, by + bh - 4, 3, 2);
        g.fillStyle(0x24242c).fillRect(k + 3, by + 2, 3, 2).fillRect(k + 3, by + bh - 4, 3, 2);
      }
      for (const [rx, ry] of [[bx + 2, by + bh / 2], [bx + bw - 3, by + bh / 2]]) g.fillStyle(shade(sh.hi, 0.3)).fillRect(rx, ry, 1, 1);
    }

    // Crushed ice.
    const iceKey = this.canvasTexture(`cooler-ice-${level}-${cs}`, W, H, (ctx) => {
      const rnd = new Phaser.Math.RandomDataGenerator([`ice${level}`]);
      ctx.fillStyle = css(0xd6ecf6); ctx.fillRect(0, 0, W, H);
      const img = ctx.getImageData(0, 0, W, H);
      for (let i = 0; i < W * H; i++) {
        const r = rnd.frac();
        const c = r < 0.07 ? 0xffffff : r < 0.17 ? 0xe8f6fc : r < 0.25 ? 0xbcdcec : r < 0.29 ? 0xa4cce2 : -1;
        if (c < 0) continue;
        img.data[i * 4] = (c >> 16) & 255; img.data[i * 4 + 1] = (c >> 8) & 255; img.data[i * 4 + 2] = c & 255;
      }
      ctx.putImageData(img, 0, 0);
      for (let k = 0; k < (W * H) / 16; k++) { // chunks: lit top-left, shaded bottom-right
        const x = rnd.between(0, W - 3), y = rnd.between(0, H - 3), w = rnd.between(2, 3), h = rnd.between(1, 2);
        ctx.fillStyle = css(0x9cc4dc); ctx.fillRect(x + 1, y + 1, w, h);
        ctx.fillStyle = css(rnd.frac() < 0.5 ? 0xffffff : 0xf0faff); ctx.fillRect(x, y, w, h);
      }
    });
    this.add.image(gx, gy, iceKey).setOrigin(0).setDepth(2);

    const top = this.add.graphics().setDepth(3);
    // Wall shadow falling on the ice.
    top.fillStyle(0x23506e, 0.28).fillRect(gx, gy, W, 2);
    top.fillStyle(0x23506e, 0.14).fillRect(gx, gy + 2, W, 2).fillRect(gx, gy, 2, H);
    // Dotted tile grid etched in the ice.
    top.fillStyle(0x7fb4d4, 0.6);
    for (let c = 1; c < cols; c++) for (let y = 1; y < H; y += 2) top.fillRect(gx + c * cs - 0.25, gy + y, 0.5, 0.5);
    for (let r = 1; r < rows; r++) for (let x = 1; x < W; x += 2) top.fillRect(gx + x, gy + r * cs - 0.25, 0.5, 0.5);
    // Built-in blue ice packs.
    for (const [x, y] of this.grid.blocked) {
      const px = gx + x * cs + 2, py = gy + y * cs + 2, s = cs - 4;
      top.fillStyle(0x10305e).fillRoundedRect(px - 0.5, py - 0.5, s + 1, s + 1, 3);
      top.fillStyle(0x3f7fe0).fillRoundedRect(px, py, s, s, 2.5);
      top.fillStyle(0x8ab8ff).fillRect(px + 2, py + 1, s - 4, 1);
      top.fillStyle(0x2a58b0).fillRect(px + 2, py + s - 2, s - 4, 1);
      top.fillStyle(0xffffff, 0.35).fillRect(px + 1, py + 2, 1, s - 5);
      const cx = Math.round(px + s / 2), cy = Math.round(py + s / 2);
      top.fillStyle(0xeaf6ff); // snowflake
      top.fillRect(cx - 3, cy, 7, 1).fillRect(cx, cy - 3, 1, 7);
      top.fillRect(cx - 2, cy - 2, 1, 1).fillRect(cx + 2, cy - 2, 1, 1).fillRect(cx - 2, cy + 2, 1, 1).fillRect(cx + 2, cy + 2, 1, 1);
    }

    // Glistening sparkles that twinkle on the ice.
    const sparkKey = this.canvasTexture('cooler-spark', 5, 5, (ctx) => {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(2, 0, 1, 5); ctx.fillRect(0, 2, 5, 1);
      ctx.fillStyle = 'rgba(200,240,255,0.8)'; ctx.fillRect(1, 1, 1, 1); ctx.fillRect(3, 3, 1, 1); ctx.fillRect(3, 1, 1, 1); ctx.fillRect(1, 3, 1, 1);
    });
    const n = Math.max(4, Math.round((cols * rows) / 2.5));
    for (let i = 0; i < n; i++) {
      const img = this.add.image(0, 0, sparkKey).setDepth(4).setAlpha(0);
      const sp = { img, t: Math.random() * Math.PI * 2, speed: 1.6 + Math.random() * 1.6 };
      this.placeSpark(sp);
      this.sparks.push(sp);
    }
  }

  private placeSpark(sp: { img: Phaser.GameObjects.Image }): void {
    const W = this.grid.cols * this.cs, H = this.grid.rows * this.cs;
    sp.img.setPosition(Math.round(this.gx0 + 3 + Math.random() * (W - 6)), Math.round(this.gy0 + 3 + Math.random() * (H - 6)));
  }

  // ---------------------------------------------------------------- pieces

  private makePiece(f: CaughtFish): Piece {
    const shape = SPECIES_SHAPE[f.species] ?? TIER_SHAPE[f.tier];
    const base = shapeCells(SHAPES[shape]);
    const craving = state.craves(f);
    const glow = asHud(this.add.graphics());
    const g = this.add.graphics();
    const img = this.add.image(0, 0, fishTexture(f.species));
    const rotBtn = asHud(this.add.graphics());
    const c = this.add.container(0, 0, [g, glow, img, rotBtn]).setDepth(DEPTH.tray);
    const p: Piece = {
      f, shape, base, rot: 0, cells: base, value: speciesById(f.species).price * (craving ? CRAVING_MULTIPLIER : 1),
      craving, at: null, c, glow, g, img, rotBtn, size: this.cs,
    };
    this.render(p, this.cs);
    return p;
  }

  private setRot(p: Piece, rot: number): void {
    p.rot = ((rot % 4) + 4) % 4;
    p.cells = rotateCells(p.base, p.rot);
  }

  /** Redraw a piece's tiles and sprite at `s` px per tile. */
  private render(p: Piece, s: number, mode: 'idle' | 'lifted' | 'bad' = 'idle'): void {
    p.size = s;
    const has = new Set(p.cells.map(([x, y]) => `${x},${y}`));
    const tint = mode === 'bad' ? GLASS.rose : TIER_TINT[p.f.tier];
    const g = p.g.clear();
    if (mode === 'lifted') for (const [x, y] of p.cells) g.fillStyle(0x0a0604, 0.28).fillRect(x * s + 2, y * s + 3, s, s);
    for (const [x, y] of p.cells) {
      g.fillStyle(shade(tint, -0.1), p.at || mode !== 'idle' ? 0.3 : 0.4).fillRect(x * s, y * s, s, s);
      g.fillStyle(0xffffff, 0.08).fillRect(x * s, y * s, s, Math.max(1, s * 0.18));
    }
    // Outer outline only (no seams between a fish's own tiles).
    const lw = s >= 16 ? 1 : 0.5;
    g.fillStyle(mode === 'bad' ? GLASS.rose : shade(tint, 0.25), 0.95);
    for (const [x, y] of p.cells) {
      if (!has.has(`${x},${y - 1}`)) g.fillRect(x * s, y * s, s, lw);
      if (!has.has(`${x},${y + 1}`)) g.fillRect(x * s, (y + 1) * s - lw, s, lw);
      if (!has.has(`${x - 1},${y}`)) g.fillRect(x * s, y * s, lw, s);
      if (!has.has(`${x + 1},${y}`)) g.fillRect((x + 1) * s - lw, y * s, lw, s);
    }
    // Craving glow: a warm gold rim + wash over the shape (pulses in update()).
    p.glow.clear();
    if (p.craving) {
      const gw = s >= 16 ? 1.5 : 1;
      for (const [x, y] of p.cells) p.glow.fillStyle(0xffc850, 0.2).fillRect(x * s, y * s, s, s);
      p.glow.fillStyle(0xffd66a, 1);
      for (const [x, y] of p.cells) {
        if (!has.has(`${x},${y - 1}`)) p.glow.fillRect(x * s, y * s, s, gw);
        if (!has.has(`${x},${y + 1}`)) p.glow.fillRect(x * s, (y + 1) * s - gw, s, gw);
        if (!has.has(`${x - 1},${y}`)) p.glow.fillRect(x * s, y * s, gw, s);
        if (!has.has(`${x + 1},${y}`)) p.glow.fillRect((x + 1) * s - gw, y * s, gw, s);
      }
    }
    // Fish sprite: fits its shape's sprite box, scaled in crisp half-pixel steps, rotated with the piece.
    const b = SPRITE_BOX[p.shape];
    const tex = p.img.frame;
    const sc = half(Math.min((b.w * s - 2) / tex.width, (b.h * s - 1) / tex.height));
    let cx = b.cx, cy = b.cy, { w: bw, h: bh } = cellsSize(p.base);
    for (let i = 0; i < p.rot; i++) { [cx, cy] = [bh - cy, cx]; [bw, bh] = [bh, bw]; }
    p.img.setScale(sc).setAngle(p.rot * 90).setPosition(cx * s, cy * s).setTint(mode === 'bad' ? 0xffc0b8 : 0xffffff);
    this.drawRotBtn(p, s, !p.at && mode === 'idle' && this.drag?.p !== p);
  }

  /** Where a tray fish's ↻ badge sits (container-local): its bounding box's top-right corner. */
  private rotBtnPos(p: Piece, s = p.size): { x: number; y: number } {
    const { w } = cellsSize(p.cells);
    return { x: w * s - 1.5, y: 1.5 };
  }

  /** The small rotate badge on a deck-tray fish: a night-glass dot with a white ↻ arrow. */
  private drawRotBtn(p: Piece, s: number, show: boolean, hot = false): void {
    const g = p.rotBtn.clear();
    if (!show) return;
    const { x, y } = this.rotBtnPos(p, s);
    const r = ROT_BTN_R;
    g.fillStyle(0x04101c, 0.35).fillCircle(x + 0.5, y + 0.8, r);
    g.fillStyle(hot ? GLASS.teal : GLASS.night, hot ? 1 : 0.9).fillCircle(x, y, r);
    g.lineStyle(0.5, 0xa6eef0, 0.8).strokeCircle(x, y, r);
    // ↻: a 3/4 arc with an arrowhead at its end.
    const ar = r * 0.52;
    g.lineStyle(1, 0xffffff, 1).beginPath().arc(x, y, ar, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(210), false).strokePath();
    const ex = x + Math.cos(Phaser.Math.DegToRad(-60)) * ar, ey = y + Math.sin(Phaser.Math.DegToRad(-60)) * ar;
    g.fillStyle(0xffffff, 1).fillTriangle(ex - 1.6, ey - 1.1, ex + 1.3, ey - 1.4, ex + 0.2, ey + 1.5);
  }

  /** The loose (tray) fish whose ↻ badge is under the pointer, if any. */
  private rotBtnAt(wx: number, wy: number): Piece | null {
    for (const p of this.pieces) {
      if (p.at || this.drag?.p === p) continue;
      const b = this.rotBtnPos(p);
      if (Phaser.Math.Distance.Between(wx, wy, p.c.x + b.x, p.c.y + b.y) <= ROT_BTN_R + 1.5) return p;
    }
    return null;
  }

  /** Rotate a fish that is still on the deck tray; the tray re-flows around its new shape. */
  private rotateTray(p: Piece | null): void {
    if (!p || p.at || this.busy) return;
    this.setRot(p, p.rot + 1);
    audio.click();
    this.layoutTray(true);
    this.hovered = p;
    this.refresh();
  }

  /** Lay the unpacked fish out on the deck tray (shelf packing, shrinking tiles for big hauls). */
  private layoutTray(animate: boolean): void {
    const loose = this.pieces.filter((p) => !p.at && p !== this.drag?.p);
    loose.sort((a, b) => Number(b.craving) - Number(a.craving) || b.value - a.value || a.f.id - b.f.id);
    // v0.5: tray fish keep the rotation the player gave them.
    const gap = 3;
    const place = (s: number) => {
      const spots: { x: number; y: number }[] = [];
      let x = 0, y = 0, rowH = 0;
      for (const p of loose) {
        const { w, h } = cellsSize(p.cells);
        const pw = w * s, ph = h * s;
        if (x > 0 && x + pw > TRAY_IN.w) { x = 0; y += rowH + gap; rowH = 0; }
        spots.push({ x: TRAY_IN.x + x, y: TRAY_IN.y + y });
        x += pw + gap;
        rowH = Math.max(rowH, ph);
      }
      return { spots, fits: y + rowH <= TRAY_IN.h };
    };
    let s = Math.min(this.cs, 22);
    let res = place(s);
    while (!res.fits && s > COOLER_TUNING.minTrayCell) res = place(--s);
    loose.forEach((p, i) => {
      this.render(p, s);
      p.c.setDepth(DEPTH.tray);
      const { x, y } = res.spots[i];
      if (animate) this.tweens.add({ targets: p.c, x, y, duration: 180, ease: 'Cubic.easeOut' });
      else p.c.setPosition(x, y);
    });
  }

  private cellXY(x: number, y: number) { return { x: this.gx0 + x * this.cs, y: this.gy0 + y * this.cs }; }

  private fitsAt(p: Piece, ox: number, oy: number, cells = p.cells): boolean {
    const { cols, rows } = this.grid;
    const idx = this.pieces.indexOf(p);
    return cells.every(([dx, dy]) => {
      const x = ox + dx, y = oy + dy;
      if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
      const o = this.occ[y * cols + x];
      return o === null || o === idx;
    });
  }

  private setOcc(p: Piece, on: boolean): void {
    if (!p.at) return;
    const idx = this.pieces.indexOf(p);
    for (const [dx, dy] of p.cells) this.occ[(p.at.y + dy) * this.grid.cols + p.at.x + dx] = on ? idx : null;
  }

  private placeAt(p: Piece, x: number, y: number, animate = true): void {
    p.at = { x, y };
    this.setOcc(p, true);
    this.render(p, this.cs);
    p.c.setDepth(DEPTH.packed + y * 0.01);
    const to = this.cellXY(x, y);
    if (animate) this.tweens.add({ targets: p.c, x: to.x, y: to.y, duration: 90, ease: 'Quad.easeOut' });
    else p.c.setPosition(to.x, to.y);
  }

  private unplace(p: Piece): void {
    this.setOcc(p, false);
    p.at = null;
  }

  // ---------------------------------------------------------------- input

  private bindInput(): void {
    const canvas = this.game.canvas;
    const noMenu = (e: Event) => e.preventDefault();
    canvas.addEventListener('contextmenu', noMenu);
    this.input.setDefaultCursor('default');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      canvas.removeEventListener('contextmenu', noMenu);
      this.input.setDefaultCursor('default');
      canvas.style.cursor = '';
    });

    this.input.on(Phaser.Input.Events.POINTER_DOWN, (ptr: Phaser.Input.Pointer) => {
      if (this.busy) return;
      if (ptr.rightButtonDown()) {
        if (this.drag) { this.rotateDrag(); return; }
        const hit = this.rotBtnAt(ptr.worldX, ptr.worldY) ?? this.pieceAt(ptr.worldX, ptr.worldY);
        if (hit && !hit.at) this.rotateTray(hit);
        else this.rotateInPlace(hit);
        return;
      }
      if (!ptr.leftButtonDown() || this.drag) return;
      this.press(ptr.worldX, ptr.worldY);
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (ptr: Phaser.Input.Pointer) => {
      this.hand = { x: ptr.worldX, y: ptr.worldY };
      if (this.drag) this.moveDrag(ptr.worldX, ptr.worldY);
      else this.hover(ptr.worldX, ptr.worldY);
    });
    const up = (ptr: Phaser.Input.Pointer) => {
      if (this.drag && !ptr.leftButtonDown()) this.drop();
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, up);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, up);
    this.input.on(Phaser.Input.Events.GAME_OUT, () => this.tip.setVisible(false));

    setSteps(this, () => (this.input.enabled ? 'cooler.pack' : null));
    onAction(this, (e) => {
      if (!e.down) return;
      switch (e.id) {
        case 'rotate':
          if (this.drag) this.rotateDrag();
          else if (this.hovered && !this.busy) {
            if (this.hovered.at) this.rotateInPlace(this.hovered);
            else this.rotateTray(this.hovered);
          }
          break;
        case 'putBack': this.cancelDrag(); break;
        case 'grab': this.grab(); break;
        case 'autoPack': this.cancelDrag(); this.runAutoPack(); break;
        case 'leave': this.leave(); break;
        case 'up': this.nudge(0, -1); break;
        case 'down': this.nudge(0, 1); break;
        case 'left': this.nudge(-1, 0); break;
        case 'right': this.nudge(1, 0); break;
      }
    });
  }

  /** The left button went down here with nothing in hand. */
  private press(wx: number, wy: number): void {
    const badge = this.rotBtnAt(wx, wy);
    if (badge) { this.rotateTray(badge); return; }
    const p = this.pieceAt(wx, wy);
    if (p) this.startDrag(p, wx, wy);
    else if (this.bowl.onCat(wx, wy)) this.bowl.pet();
  }

  // ---------------------------------------------------------------- the gamepad's hand

  /** Pick up what's under the hand, let go of what's in it, or press the button it points at. */
  private grab(): void {
    if (this.busy) return;
    const { x, y } = this.hand;
    if (this.drag) { this.drop(); return; }
    if (this.ui.pressHand()) return;
    // A fish's badge is for the mouse: the hand has a button for that.
    const p = this.pieceAt(x, y) ?? (this.bowl.onCat(x, y) ? null : this.pieceNear(x, y));
    if (!p) { this.press(x, y); return; }
    const w = cellsSize(p.cells).w * p.size, h = cellsSize(p.cells).h * p.size;
    this.startDrag(p, Phaser.Math.Clamp(x, p.c.x + 1, p.c.x + w - 1), Phaser.Math.Clamp(y, p.c.y + 1, p.c.y + h - 1));
  }

  /** The fish closest to a point that just misses them all. */
  private pieceNear(x: number, y: number): Piece | null {
    const { reach } = COOLER_TUNING.hand;
    for (let r = 2; r <= reach; r++) for (let i = 0; i < 8; i++) {
      const p = this.pieceAt(x + Math.cos((i * Math.PI) / 4) * r, y + Math.sin((i * Math.PI) / 4) * r);
      if (p) return p;
    }
    return null;
  }

  private nudge(dx: number, dy: number): void { this.glide = 0; this.moveHand(dx * this.cs, dy * this.cs); }

  private moveHand(dx: number, dy: number): void {
    const x = this.hand.x = Phaser.Math.Clamp(this.hand.x + dx, 3, GAME_WIDTH - 3), y = this.hand.y = Phaser.Math.Clamp(this.hand.y + dy, 3, GAME_HEIGHT - 3);
    if (this.drag) this.moveDrag(x, y); else this.hover(x, y);
  }

  private updateHand(dt: number): void {
    if (device.now !== 'pad' || !this.input.enabled || sheetOpen()) return;
    const T = COOLER_TUNING.hand, s = padStick(this, 'L'), push = Math.hypot(s.x, s.y);
    const hx = Number(isHeld(this, 'right')) - Number(isHeld(this, 'left')), hy = Number(isHeld(this, 'down')) - Number(isHeld(this, 'up'));
    this.glide = hx || hy ? this.glide + dt : 0;
    const v = push ? T.speed * push ** (T.curve - 1) : 0, d = this.glide > T.padHold ? T.padSpeed / Math.hypot(hx, hy) : 0;
    this.moveHand((s.x * v + hx * d) * dt, (s.y * v + hy * d) * dt);
    if (this.ui.moveHand(this.hand.x, this.hand.y, !!this.drag)) this.tip.setVisible(false);
  }

  private pieceAt(wx: number, wy: number): Piece | null {
    let best: Piece | null = null;
    for (const p of this.pieces) {
      if (this.drag?.p === p) continue;
      const lx = (wx - p.c.x) / p.size, ly = (wy - p.c.y) / p.size;
      const cx = Math.floor(lx), cy = Math.floor(ly);
      if (p.cells.some(([x, y]) => x === cx && y === cy) && (!best || p.c.depth >= best.c.depth)) best = p;
    }
    return best;
  }

  private hover(wx: number, wy: number): void {
    const badge = this.rotBtnAt(wx, wy);
    const p = badge ?? this.pieceAt(wx, wy);
    if (this.hovered && this.hovered !== badge && !this.hovered.at) this.drawRotBtn(this.hovered, this.hovered.size, true);
    if (badge) this.drawRotBtn(badge, badge.size, true, true);
    this.hovered = p;
    this.input.setDefaultCursor(!this.busy && (badge || (!p && this.bowl.onCat(wx, wy))) ? 'pointer' : p && !this.busy ? 'grab' : 'default');
    if (!p) { this.tip.setVisible(false); return; }
    const sp = speciesById(p.f.species);
    const tiles = p.base.length;
    const pad = device.now === 'pad', turn = promptWord('cooler.pack/rotate');
    this.tipText.setText(badge && !pad ? 'Rotate 90°  ·  R or right-click works too'
      : `${sp.name}  ·  ${money(p.value)}  ·  ${tiles} tile${tiles > 1 ? 's' : ''}${p.craving ? '  ·  2× Craving' : ''}  ·  ${turn} rotates`);
    this.tipText.setTint(p.craving ? GLASS.amber : GLASS.ink);
    const w = Math.ceil(this.tipText.width) + 12, h = 14;
    this.tipBg.clear().fillStyle(GLASS.night, 0.88).fillRoundedRect(0, 0, w, h, 7).lineStyle(0.5, 0xa6eef0, 0.45).strokeRoundedRect(0, 0, w, h, 7);
    this.tip.setPosition(Math.round(Phaser.Math.Clamp(wx + (pad ? 17 : 8), 2, 336 - w)), Math.round(Phaser.Math.Clamp(wy + (pad ? 24 : 10), 2, GAME_HEIGHT - h - 2))).setVisible(true);
  }

  private startDrag(p: Piece, wx: number, wy: number): void {
    // Grab point in tiles, measured at the size the piece is drawn now (tray pieces are smaller).
    const gx = (wx - p.c.x) / p.size, gy = (wy - p.c.y) / p.size;
    this.drag = { p, gx, gy, from: { at: p.at ? { ...p.at } : null, rot: p.rot }, snap: null, wx, wy };
    this.tweens.killTweensOf(p.c);
    this.unplace(p);
    this.render(p, this.cs, 'lifted');
    p.c.setDepth(DEPTH.lifted);
    this.tip.setVisible(false);
    this.input.setDefaultCursor('grabbing');
    audio.click();
    this.moveDrag(wx, wy);
    this.refresh();
  }

  private moveDrag(wx: number, wy: number): void {
    const d = this.drag;
    if (!d) return;
    const cs = this.cs;
    d.wx = wx; d.wy = wy;
    const x = wx - d.gx * cs, y = wy - d.gy * cs;
    d.p.c.setPosition(x, y);
    const overBox = wx >= this.box.x && wx <= this.box.x + this.box.w && wy >= this.box.y && wy <= this.box.y + this.box.h;
    if (!overBox || this.bowl.hit(wx, wy)) { d.snap = null; this.drawGhost(); return; }
    const ox = Math.round((x - this.gx0) / cs), oy = Math.round((y - this.gy0) / cs);
    d.snap = { x: ox, y: oy, ok: this.fitsAt(d.p, ox, oy), over: true };
    this.drawGhost();
  }

  private drawGhost(): void {
    const g = this.ghost.clear();
    const d = this.drag;
    if (!d?.snap) return;
    const { cols, rows } = this.grid;
    const cs = this.cs;
    const ok = d.snap.ok;
    const col = ok ? GLASS.mint : 0xff4a3a;
    const has = new Set(d.p.cells.map(([x, y]) => `${x},${y}`));
    const lw = 1.5;
    for (const [dx, dy] of d.p.cells) {
      const x = d.snap.x + dx, y = d.snap.y + dy;
      const { x: px, y: py } = this.cellXY(x, y);
      const bad = x < 0 || y < 0 || x >= cols || y >= rows || this.occ[y * cols + x] !== null;
      g.fillStyle(col, ok ? 0.22 : bad ? 0.5 : 0.18).fillRect(px, py, cs, cs);
      if (bad) { // blocked tile: a little red cross
        const m = cs / 2;
        g.fillStyle(0xffffff, 0.85).fillRect(px + m - 3, py + m - 0.5, 6, 1).fillRect(px + m - 0.5, py + m - 3, 1, 6);
      }
      g.fillStyle(col, 1);
      if (!has.has(`${dx},${dy - 1}`)) g.fillRect(px - 0.5, py - 0.5, cs + 1, lw);
      if (!has.has(`${dx},${dy + 1}`)) g.fillRect(px - 0.5, py + cs - lw + 0.5, cs + 1, lw);
      if (!has.has(`${dx - 1},${dy}`)) g.fillRect(px - 0.5, py - 0.5, lw, cs + 1);
      if (!has.has(`${dx + 1},${dy}`)) g.fillRect(px + cs - lw + 0.5, py - 0.5, lw, cs + 1);
    }
  }

  /** Rotate the dragged fish 90° clockwise around the grab point. */
  private rotateDrag(): void {
    const d = this.drag;
    if (!d) return;
    const { h } = cellsSize(d.p.cells);
    [d.gx, d.gy] = [h - d.gy, d.gx];
    this.setRot(d.p, d.p.rot + 1);
    this.render(d.p, this.cs, 'lifted');
    audio.click();
    this.moveDrag(d.wx, d.wy);
  }

  /** Right-click a packed fish: rotate it where it lies if there's room, else shake. */
  private rotateInPlace(p: Piece | null): void {
    if (!p?.at) return;
    const at = p.at;
    const next = rotateCells(p.base, p.rot + 1);
    const { w, h } = cellsSize(p.cells);
    const { w: nw, h: nh } = cellsSize(next);
    const cx = at.x + w / 2, cy = at.y + h / 2; // keep the origin, else the centre, roughly in place
    const tries = [[at.x, at.y], [Math.round(cx - nw / 2), Math.round(cy - nh / 2)], [Math.floor(cx - nw / 2), Math.floor(cy - nh / 2)], [Math.ceil(cx - nw / 2), Math.ceil(cy - nh / 2)]];
    this.unplace(p);
    const spot = tries.find(([x, y]) => this.fitsAt(p, x, y, next));
    if (spot) {
      this.setRot(p, p.rot + 1);
      this.placeAt(p, spot[0], spot[1], false);
      audio.click();
    } else {
      this.placeAt(p, at.x, at.y, false);
      this.startShake(p);
    }
    this.refresh();
  }

  private drop(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.ghost.clear();
    this.input.setDefaultCursor('default');
    const p = d.p;
    if (this.bowl.hit(d.wx, d.wy)) this.offerBowl(p, d.from);
    else if (d.snap?.ok) {
      this.placeAt(p, d.snap.x, d.snap.y);
      audio.land();
    } else if (d.snap?.over) {
      // Blocked: gentle red shake, then back where it came from.
      this.render(p, this.cs, 'bad');
      this.startShake(p, () => this.returnPiece(p, d.from));
    } else {
      this.layoutTray(true);
    }
    this.confirmEmpty = false;
    this.refresh();
  }

  /** Let go over the bowl: he eats it, or it goes back where it came from. */
  private offerBowl(p: Piece, from: Drag['from']): void {
    const answer = offer(state, p.f);
    if (!this.bowl.feed(p.f)) {
      if (answer !== 'eat') this.toast(REFUSAL[answer], GLASS.amber);
      this.render(p, this.cs, 'bad');
      this.startShake(p, () => this.returnPiece(p, from));
      return;
    }
    this.pieces = this.pieces.filter((o) => o !== p);
    // The ice remembers fish by their place in the list, which has just closed up.
    this.occ = this.occ.map((o) => (o === -1 ? -1 : null));
    for (const o of this.pieces) this.setOcc(o, true);
    if (this.hovered === p) this.hovered = null;
    p.c.destroy();
    this.layoutTray(true);
  }

  private cancelDrag(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.ghost.clear();
    this.returnPiece(d.p, d.from);
  }

  private returnPiece(p: Piece, from: Drag['from']): void {
    if (from.at) this.setRot(p, from.rot);
    if (from.at && this.fitsAt(p, from.at.x, from.at.y)) this.placeAt(p, from.at.x, from.at.y);
    else { p.at = null; this.layoutTray(true); }
    this.refresh();
  }

  private startShake(p: Piece, done?: () => void): void {
    if (this.shake) this.shake.p.c.x = this.shake.x;
    this.shake = { p, t: 0, x: p.c.x };
    this.busy = true;
    audio.click();
    this.time.delayedCall(260, () => {
      if (this.shake?.p === p) { p.c.x = this.shake.x; this.shake = null; }
      this.busy = false;
      this.render(p, p.at ? this.cs : p.size);
      done?.();
    });
  }

  // ---------------------------------------------------------------- actions

  private runAutoPack(): void {
    if (this.busy || this.drag || !this.pieces.length) return;
    const res = autoPack(this.grid, this.pieces.map((p) => ({
      id: p.f.id, cells: p.base, value: p.value, craving: p.craving, key: `${p.f.species}:${p.craving ? 1 : 0}`,
    })));
    const cur = this.stats();
    const curScore = cur.value * (cur.tiles === this.usable ? COOLER_TUNING.tightPackScore : 1);
    const newScore = res.value * (res.tiles === res.usable ? COOLER_TUNING.tightPackScore : 1);
    if (newScore <= curScore + 1e-6 && cur.packed > 0) { this.toast('Already packed for top value!', GLASS.mint); return; }

    // Clear, then cascade fish in (top-left first), unpacked ones slide back onto the tray.
    for (const p of this.pieces) { this.unplace(p); this.tweens.killTweensOf(p.c); }
    const byId = new Map(this.pieces.map((p) => [p.f.id, p]));
    const order = [...res.placements].sort((a, b) => a.y - b.y || a.x - b.x);
    for (const pl of order) {
      const p = byId.get(pl.id)!;
      this.setRot(p, pl.rot);
      p.at = { x: pl.x, y: pl.y };
      this.setOcc(p, true);
    }
    this.layoutTray(true);
    this.busy = true;
    const step = COOLER_TUNING.cascadeStep;
    order.forEach((pl, i) => {
      const p = byId.get(pl.id)!;
      const to = this.cellXY(pl.x, pl.y);
      this.time.delayedCall(i * step, () => {
        this.render(p, this.cs, 'lifted');
        p.c.setDepth(DEPTH.lifted + i * 0.01);
        this.tweens.add({
          targets: p.c, x: to.x, y: to.y, duration: 170, ease: 'Back.easeOut',
          onComplete: () => { this.render(p, this.cs); p.c.setDepth(DEPTH.packed + pl.y * 0.01); audio.click(); },
        });
      });
    });
    this.time.delayedCall(order.length * step + 190, () => { this.busy = false; this.refresh(); if (order.length) audio.coin(); });
    this.confirmEmpty = false;
    this.refresh();
  }

  private unpackAll(): void {
    if (this.busy || this.drag) return;
    for (const p of this.pieces) this.unplace(p);
    this.layoutTray(true);
    this.confirmEmpty = false;
    this.refresh();
  }

  private stats() {
    const packed = this.pieces.filter((p) => p.at);
    return {
      packed: packed.length,
      value: packed.reduce((s, p) => s + p.value, 0),
      tiles: packed.reduce((s, p) => s + p.cells.length, 0),
    };
  }

  private leave(): void {
    if (this.busy) return;
    if (this.drag) this.cancelDrag();
    const st = this.stats();
    if (!st.packed && this.pieces.length && !this.confirmEmpty) { this.confirmEmpty = true; this.refresh(); return; }
    state.cooler = this.pieces.filter((p) => p.at).map((p) => p.f);
    state.tightPack = st.tiles === this.usable && this.usable > 0;
    goTo(this, 'Transition', { kind: 'evening', next: state.nightScene });
  }

  private toast(msg: string, color: number): void {
    const t = text(this, 7, 7, msg, { color, bold: true, origin: [0, 0.5] });
    const w = Math.ceil(t.width) + 14;
    const bg = this.add.graphics().fillStyle(GLASS.night, 0.86).fillRoundedRect(0, 0, w, 14, 7).lineStyle(0.5, color, 0.7).strokeRoundedRect(0, 0, w, 14, 7);
    const c = asHud(this.add.container(Math.round(this.gx0 + (this.grid.cols * this.cs) / 2 - w / 2), Math.round(this.box.y - 16), [bg, t]).setDepth(DEPTH.fx));
    c.setAlpha(0).setY(c.y + 6);
    this.tweens.add({ targets: c, y: c.y - 6, alpha: 1, duration: 220, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, y: c.y - 12, alpha: 0, delay: 1500, duration: 500, onComplete: () => c.destroy() });
  }

  /** Fresh-Packed celebration: ice sparkles burst out of the cooler. */
  private celebrate(): void {
    audio.perfect();
    const cx = this.gx0 + (this.grid.cols * this.cs) / 2, cy = this.gy0 + (this.grid.rows * this.cs) / 2;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.3;
      const r = 40 + Math.random() * 40;
      const s = this.add.image(cx, cy, 'cooler-spark').setDepth(DEPTH.fx).setScale(1 + Math.random());
      this.tweens.add({ targets: s, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.7, alpha: 0, duration: 650 + Math.random() * 250, ease: 'Cubic.easeOut', onComplete: () => s.destroy() });
    }
    this.toast('Fresh-Packed!  +10% tips tonight', GLASS.mint);
  }

  private refresh(): void {
    const st = this.stats();
    const tight = st.tiles === this.usable && this.usable > 0;
    const loose = this.pieces.length - st.packed;
    this.trayLabel.setText(loose ? `Today's catch  ·  ${loose} on deck` : `Today's catch  ·  all packed`);
    this.ui.update({ value: money(st.value), packed: st.packed, released: loose, tiles: st.tiles, usable: this.usable, tight, confirmEmpty: this.confirmEmpty });
    // Celebrate once each time the cooler becomes 100% full (after an Auto-Pack cascade finishes).
    if (!this.busy) {
      if (tight && !this.wasTight) this.celebrate();
      this.wasTight = tight;
    }
  }

  update(_t: number, delta: number): void {
    const dt = delta / 1000;
    for (const sp of this.sparks) {
      sp.t += dt * sp.speed;
      if (sp.t > Math.PI * 2) { sp.t -= Math.PI * 2; this.placeSpark(sp); }
      const a = Math.sin(sp.t);
      sp.img.setAlpha(a > 0.55 ? (a - 0.55) / 0.45 : 0);
    }
    this.updateHand(dt);
    this.glowT += dt;
    this.bowl.update(dt, this.drag && { f: this.drag.p.f, x: this.drag.wx, y: this.drag.wy });
    const pulse = 0.6 + 0.4 * Math.sin(this.glowT * 3.2);
    for (const p of this.pieces) if (p.craving) p.glow.setAlpha(pulse);
    if (this.shake) {
      this.shake.t += dt;
      const k = Math.max(0, 1 - this.shake.t / 0.26);
      this.shake.p.c.x = this.shake.x + Math.sin(this.shake.t * 55) * 2 * k;
    }
  }
}
