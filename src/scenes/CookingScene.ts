// Night cycle, Location 1: Beach Grill. Three grill slots, up to three seated guests, no patience timers.
import Phaser from 'phaser';
import {
  AUTO_END_NIGHT_DELAY, DONENESS, DOUBLE_CLICK_MS, SERVE_FLY_MS, DONENESS_THRESHOLDS, GRILL, MAX_SEATED_CUSTOMERS, ORDERABLE_DONENESS, PERFECT_ACCURACY,
  SEASONINGS, SEASONING_COLORS, SEASONING_WEIGHTS, STREAK_BONUS_PER_PLATE, TOPPINGS, TOPPING_COLORS, TOPPING_WEIGHTS, type Doneness,
} from '../config/cookingData';
import { fishTexture, speciesById } from '../config/fishData';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, GLASS, PALETTE } from '../config/gameConfig';
import { state, type CaughtFish } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { GrillMinigame, donenessOf } from '../systems/GrillMinigame';
import { recordPlate } from '../systems/JournalSystem';
import { makeAvatar } from '../ui/avatarArt';
import { showAwards } from '../ui/milestonePopup';
import { accuracy, payout, type Order } from '../systems/RatingSystem';
import { PauseMenu } from '../ui/PauseMenu';
import { fitScale, onUiScale } from '../ui/uiScale';
import { button, glassPanel, glassPill, goTo, money, onKey, text, type Button } from '../ui/widgets';

interface Guest { order: Order; fish: CaughtFish; tex: string; status: 'waiting' | 'cooking' | 'leaving'; }
interface SeatView {
  ticketG: Phaser.GameObjects.Graphics; lines: Phaser.GameObjects.Text[]; sprite: Phaser.GameObjects.Image;
  status: Phaser.GameObjects.Text; statusG: Phaser.GameObjects.Graphics; statusBox: Phaser.GameObjects.Container;
  ticket: Phaser.GameObjects.Container; badge: Phaser.GameObjects.Text;
}
interface Puff { s: Phaser.GameObjects.Image; vx: number; vy: number; life: number; max: number; }

const SEAT_COLORS = [PALETTE.turquoise, PALETTE.tangerine, 0xe86a8a];
// Night-glass type: white on deep ocean glass, with an icy blue for secondary lines.
const DIM_ON_DEEP = 0x9cc8e4;
// Doneness ink on the ice tickets (darker than the bar colors so it reads on light glass).
const DONENESS_INK: Record<string, number> = { 'Light Sear': 0xa8661a, Medium: 0x8a4a1c, 'Well-Blackened': 0x4a2a18 };
const SLOT_X = [166, 248, 330];
const GRATE_Y = 146;
const DONENESS_BAR_COLORS: Record<Doneness, number> = {
  Raw: 0xe89aa0, 'Light Sear': 0xf0c070, Medium: 0xc8803a, 'Well-Blackened': 0x6a3a20, Burnt: 0x201818,
};
const DONENESS_TINT: Record<Doneness, number> = {
  Raw: 0xffffff, 'Light Sear': 0xffd8a8, Medium: 0xd89a60, 'Well-Blackened': 0x8a5a3a, Burnt: 0x3a2a2a,
};

function weighted<T>(items: readonly T[], weights: number[]): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

export class CookingScene extends Phaser.Scene {
  private grill!: GrillMinigame;
  private queue: Guest[] = [];
  private seats: (Guest | null)[] = [];
  private seatViews: SeatView[] = [];
  private selected = -1;
  private earnings = 0;
  private total = 0;
  private grillG!: Phaser.GameObjects.Graphics;
  private fishOnGrill: (Phaser.GameObjects.Image | null)[] = [];
  private slotLabels: Phaser.GameObjects.Text[] = [];
  private flames: Phaser.GameObjects.Image[] = [];
  private puffs: Puff[] = [];
  private emitAcc = [0, 0, 0];
  private tempText!: Phaser.GameObjects.Text;
  private lidState!: Phaser.GameObjects.Text;
  private leftG!: Phaser.GameObjects.Container;
  private rightG!: Phaser.GameObjects.Container;
  private rowsG!: Phaser.GameObjects.Container;
  private thermoG!: Phaser.GameObjects.Graphics;
  private hud!: {
    earn: Phaser.GameObjects.Text; served: Phaser.GameObjects.Text; queue: Phaser.GameObjects.Text;
    streak: Phaser.GameObjects.Text; hint: Phaser.GameObjects.Text;
  };
  private pause: PauseMenu | null = null;
  private streak = 0;
  private ending = false;
  private finished = false;
  private grillReady = false; // false on an empty night (no grill objects are built)
  private coinFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private lidBtn!: Button;
  private serveBtn!: Button;
  private seasonBtns: Button[] = [];
  private toppingBtns: Button[] = [];
  private closeBtn!: Button;
  private bulbs: Phaser.GameObjects.Rectangle[] = [];
  private elapsed = 0;
  private flashUntil = 0;
  private hintScale = 1;
  private hintG!: Phaser.GameObjects.Graphics;
  private hintKey = '';
  // Double-click tracking: what was last clicked, when, and whether its fish was already cooking then.
  private lastTap: { key: string; at: number } = { key: '', at: -1e9 };

  constructor() { super('Cooking'); }

  init(): void {
    this.grill = new GrillMinigame();
    this.queue = [];
    this.seats = Array(MAX_SEATED_CUSTOMERS).fill(null);
    this.seatViews = [];
    this.selected = -1;
    this.earnings = 0;
    this.fishOnGrill = [null, null, null];
    this.slotLabels = [];
    this.flames = [];
    this.puffs = [];
    this.seasonBtns = [];
    this.toppingBtns = [];
    this.bulbs = [];
    this.elapsed = 0;
    this.streak = 0;
    this.ending = false;
    this.finished = false;
    this.grillReady = false;
    this.pause = null;
    this.lastTap = { key: '', at: -1e9 };
    state.served = [];
    state.unserved = 0;
  }

  create(): void {
    this.cameras.main.fadeIn(400, 23, 20, 28);
    this.add.image(0, 0, 'night').setOrigin(0);
    this.makeStringLights();
    audio.setAmbient('night');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => audio.stopLoops());

    if (!state.cooler.length) { this.emptyNight(); return; }
    // The player's avatar runs the grill from behind the counter, between the first two guests.
    makeAvatar(this, 162, 116, { anim: 'idle' });
    this.makePanels();

    // Every fish in the cooler becomes one guest's order.
    const fish = Phaser.Utils.Array.Shuffle([...state.cooler]);
    this.queue = fish.map((f) => ({
      fish: f,
      tex: `cust-${Phaser.Math.Between(0, 5)}`,
      status: 'waiting' as const,
      order: {
        tier: f.tier,
        species: f.species,
        doneness: Phaser.Utils.Array.GetRandom(ORDERABLE_DONENESS),
        seasoning: weighted(SEASONINGS, SEASONING_WEIGHTS),
        topping: weighted(TOPPINGS, TOPPING_WEIGHTS),
      },
    }));
    this.total = this.queue.length;

    this.makeHud();
    this.makeSeats();
    this.makeGrill();
    this.makeControls();
    this.coinFx = this.add.particles(0, 0, 'coin', {
      speed: { min: 60, max: 150 }, angle: { min: 220, max: 320 }, gravityY: 360, lifespan: { min: 600, max: 900 },
      rotate: { min: 0, max: 360 }, emitting: false,
    }).setDepth(40);
    this.pause = new PauseMenu(this, () => !this.ending);
    onUiScale(this, (sc) => this.layoutUi(sc));
    this.grillReady = true;
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) this.time.delayedCall(300 + i * 450, () => this.seatNext(i));
  }

  // ---------- setup ----------
  private makeStringLights() {
    const g = this.add.graphics();
    g.lineStyle(1, 0x3a3048);
    const pts: [number, number][] = [];
    for (let x = 0; x <= GAME_WIDTH; x += 4) pts.push([x, 8 + Math.sin((x / GAME_WIDTH) * Math.PI * 3) * 5 + 6]);
    for (let i = 1; i < pts.length; i++) g.lineBetween(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
    for (let x = 10; x < GAME_WIDTH; x += 24) {
      const y = 8 + Math.sin((x / GAME_WIDTH) * Math.PI * 3) * 5 + 8;
      this.bulbs.push(this.add.rectangle(x, y, 2, 3, x % 48 === 10 ? PALETTE.tangerine : PALETTE.canola));
    }
  }

  /** Static stone panels go in first so everything else draws on top of them. */
  private makePanels() {
    const g = this.add.graphics();
    // Counter plank in front of the guests.
    g.fillStyle(0x5a3a24).fillRect(0, 110, GAME_WIDTH, 8);
    g.fillStyle(0x8a5a34).fillRect(0, 110, GAME_WIDTH, 2);
    g.fillStyle(0x3a2418).fillRect(0, 117, GAME_WIDTH, 1);
  }

  private makeHud() {
    // Left HUD panel, built in local coordinates and anchored top-left at (4, 122) for UI Scale.
    this.leftG = this.add.container(4, 122);
    const pg = this.add.graphics();
    glassPanel(pg, 0, 0, 110, 80, { tone: 'deep', radius: 7 });
    // Night number as a small ice pill; tonight's money is the big line.
    glassPill(pg, 5, 4, 40, 11, { tone: 'ice', shadow: false });
    const night = text(this, 25, 9.5, `Night ${state.day}`, { color: GLASS.navy, origin: [0.5, 0.5], shadow: false, bold: true, scale: 0.85 });
    const earn = text(this, 6, 17, '', { color: GLASS.gold, bold: true, scale: 1.25 });
    const served = text(this, 6, 30, '', { color: GLASS.white });
    const queue = text(this, 6, 39.5, '', { color: DIM_ON_DEEP });
    const streak = text(this, 6, 49, '', { color: DIM_ON_DEEP });
    this.leftG.add([pg, night, earn, served, queue, streak]);
    this.hintG = this.add.graphics().setDepth(20);
    const hint = text(this, GAME_WIDTH / 2, GAME_HEIGHT - 8, '', { color: GLASS.white, origin: [0.5, 0.5], depth: 21 });
    this.hud = { earn, served, queue, streak, hint };
  }

  private makeSeats() {
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      const x = this.seatX(i);
      const ticketG = this.add.graphics();
      // Order ticket: its own container (local 120x50) so UI Scale can resize it over the guest.
      const ticket = this.add.container(x, 14);
      const lines = [0, 1, 2, 3].map((k) => text(this, 0, 0, '', { shadow: false, bold: k < 2, scale: k === 0 ? 1.1 : 0.95 }));
      const badge = text(this, 107, 7, '×2', { color: GLASS.navy, shadow: false, bold: true, origin: [0.5, 0.5] }).setVisible(false);
      ticket.add([ticketG, ...lines, badge]);
      const sprite = this.add.image(x + 75, 112, 'cust-0').setOrigin(0.5, 1).setScale(2).setVisible(false);
      // Status line under the ticket: a small deep-glass pill (local origin = its top center).
      const statusBox = this.add.container(x + 75, 67);
      const statusG = this.add.graphics();
      const status = text(this, 0, 5.5, '', { origin: [0.5, 0.5], color: GLASS.white, scale: 0.9 });
      statusBox.add([statusG, status]);
      const zone = this.add.zone(x + 75, 62, 150, 96).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.clickSeat(i));
      this.seatViews.push({ ticketG, lines, sprite, status, statusG, statusBox, ticket, badge });
    }
  }

  private seatX(i: number) { return 9 + i * 156; }

  private makeGrill() {
    this.add.rectangle(248, 180, 270, 70, PALETTE.tangerine, 0.08).setBlendMode(Phaser.BlendModes.ADD);
    for (let i = 0; i < 9; i++) this.flames.push(this.add.image(140 + i * 27, GRATE_Y + 14, 'flame').setOrigin(0.5, 1));
    this.grillG = this.add.graphics();
    for (let i = 0; i < 3; i++) {
      const zone = this.add.zone(SLOT_X[i], GRATE_Y, 78, 52).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.clickSlot(i));
      this.slotLabels.push(text(this, SLOT_X[i], 176, '', { origin: [0.5, 0], color: GLASS.white, align: 1, scale: 0.95 }).setDepth(3));
    }
  }

  private makeControls() {
    // Thermometer + lid on the right: a group anchored top-right at (476, 122) for UI Scale.
    this.rightG = this.add.container(GAME_WIDTH - 4, 122);
    const pg = this.add.graphics();
    glassPanel(pg, -96, 0, 96, 80, { tone: 'deep', radius: 7 });
    this.thermoG = this.add.graphics();
    this.tempText = text(this, -38, 5, '', { origin: [0.5, 0], color: GLASS.white, bold: true, scale: 1.25 });
    this.lidBtn = button(this, -70, 22, 64, 18, 'Close lid', () => this.toggleLid(), { variant: 'secondary' });
    this.serveBtn = button(this, -70, 44, 64, 18, 'Serve', () => { if (this.selected >= 0) this.serve(this.selected); }, { variant: 'primary' });
    const lidState = text(this, -38, 69, '', { origin: [0.5, 0.5], color: DIM_ON_DEEP, scale: 0.8 });
    this.lidState = lidState;
    this.rightG.add([pg, this.thermoG, this.tempText, this.lidBtn.container, this.serveBtn.container, lidState]);
    this.closeBtn = button(this, 6, 60, 98, 16, 'Close up', () => this.finish(), { variant: 'secondary' });
    this.leftG.add(this.closeBtn.container);

    // Seasoning and topping rows: frosted ice chips with a color swatch. The row's label sits in
    // the tray; with no fish selected the chips stay clickable (they explain what to do) but dim.
    const bw = 88, gap = 2.5, lw = 16;
    this.rowsG = this.add.container(6, 208);
    const tray = this.add.graphics();
    glassPanel(tray, -3, -3, lw + 5 * bw + 4 * gap + 6, 42, { tone: 'deep', radius: 8, alpha: 0.9 });
    const lab = (y: number, s: string) => text(this, lw / 2 - 1, y, s, { origin: [0.5, 0.5], color: DIM_ON_DEEP, scale: 0.7, bold: true });
    this.rowsG.add([tray, lab(8, 'Rub'), lab(28, 'Top')]);
    SEASONINGS.forEach((s, i) => this.seasonBtns.push(button(this, lw + i * (bw + gap), 0, bw, 16, s, () => this.applySeasoning(i), { variant: 'secondary', swatch: SEASONING_COLORS[s] })));
    TOPPINGS.forEach((t, i) => this.toppingBtns.push(button(this, lw + i * (bw + gap), 20, bw, 16, t, () => this.applyTopping(i), { variant: 'secondary', swatch: TOPPING_COLORS[t] })));
    this.rowsG.add([...this.seasonBtns, ...this.toppingBtns].map((b) => b.container));

    onKey(this, (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') { this.pause?.toggle(); return; }
      if (this.pause?.paused) return;
      if (e.code === 'Space' || e.code === 'KeyL') this.toggleLid();
      else if (e.code === 'Digit1') this.select(0);
      else if (e.code === 'Digit2') this.select(1);
      else if (e.code === 'Digit3') this.select(2);
      else if (e.code === 'Enter' && this.selected >= 0) this.serve(this.selected);
    });
  }

  private emptyNight() {
    const g = this.add.graphics();
    g.fillStyle(GLASS.ice, 0.5).fillRoundedRect(GAME_WIDTH / 2 - 130, 88, 260, 84, 10);
    glassPanel(g, GAME_WIDTH / 2 - 130, 88, 260, 84, { tone: 'ice', radius: 10 });
    text(this, GAME_WIDTH / 2, 106, 'The cooler is empty', { scale: 2, origin: [0.5, 0.5], color: GLASS.navy });
    text(this, GAME_WIDTH / 2, 126, 'No fish, no grill tonight. Catch more tomorrow.', { origin: [0.5, 0.5], color: GLASS.navySoft });
    button(this, GAME_WIDTH / 2 - 60, 142, 120, 18, 'See the reviews', () => this.finish(), { variant: 'primary' });
  }

  /**
   * UI Scale. Side panels grow toward the grill only as far as it leaves room, the season/topping
   * rows already span the full width so they only shrink, and tickets grow over their guests.
   */
  private layoutUi(s: number) {
    const side = fitScale(s, 110, 80, 124 - 4 - 2, 208 - 122);
    this.leftG.setScale(side);
    this.rightG.setScale(fitScale(s, 96, 80, GAME_WIDTH - 4 - 374, 208 - 122));
    const rows = Math.min(s, 1);
    this.rowsG.setScale(rows).setPosition(GAME_WIDTH / 2 - 233 * rows, 244 - 36 * rows);
    const t = fitScale(s, 120, 50, 154);
    const top = Math.round(14 - (t - 1) * 30);
    this.seatViews.forEach((v, i) => {
      const cx = this.seatX(i) + 75;
      v.ticket.setScale(t).setPosition(Math.round(cx - 60 * t), top);
      // The status pill hangs off the ticket's bottom edge like a tab, clear of the guest's head.
      v.statusBox.setScale(Math.min(t, 1.15)).setY(Math.round(top + 48 * t));
    });
    this.hintScale = s;
  }

  // ---------- guests ----------
  private seatNext(i: number) {
    if (this.seats[i] || !this.queue.length) { this.refreshSeat(i); return; }
    const guest = this.queue.shift()!;
    this.seats[i] = guest;
    const v = this.seatViews[i];
    v.sprite.setTexture(guest.tex).setVisible(true).setAlpha(0).setY(122);
    this.tweens.add({ targets: v.sprite, alpha: 1, y: 112, duration: 300, ease: 'Back.easeOut' });
    this.refreshSeat(i);
  }

  private refreshSeat(i: number) {
    const v = this.seatViews[i];
    const guest = this.seats[i];
    v.ticketG.clear();
    v.statusG.clear();
    if (!guest) {
      v.badge.setVisible(false);
      v.lines.forEach((l) => l.setText(''));
      v.status.setText('');
      return;
    }
    const o = guest.order;
    const craving = state.isCraving(o.tier);
    // Ice-glass order ticket (local 120x50): seat-colored accent bar, fish + doneness, then two
    // chips for the seasoning and topping with their swatches.
    const g = v.ticketG;
    glassPanel(g, 0, 0, 120, 50, { tone: 'ice', radius: 6 });
    g.fillStyle(SEAT_COLORS[i], 1).fillRoundedRect(3, 4, 3, 42, 1.5);
    const chip = (y: number, sw: number) => {
      g.fillStyle(GLASS.sky, 0.7).fillRoundedRect(9, y, 106, 10, 5);
      g.lineStyle(0.5, GLASS.edge, 0.8).strokeRoundedRect(9, y, 106, 10, 5);
      g.fillStyle(sw, 1).fillCircle(15, y + 5, 2.6);
      g.lineStyle(0.5, GLASS.navy, 0.8).strokeCircle(15, y + 5, 2.6);
    };
    chip(26, SEASONING_COLORS[o.seasoning]);
    chip(37.5, TOPPING_COLORS[o.topping]);
    if (craving) {
      // Craving badge: a gold pill in the corner (pays 2x tonight).
      g.fillStyle(GLASS.gold, 1).fillRoundedRect(98, 2.5, 18, 9, 4.5);
      g.fillStyle(0xffffff, 0.45).fillRoundedRect(99, 3, 16, 3.5, { tl: 3, tr: 3, bl: 0, br: 0 });
    }
    v.lines[0].setText(speciesById(o.species).shortName).setTint(GLASS.navy).setPosition(9, 2.5);
    v.lines[1].setText(o.doneness).setTint(DONENESS_INK[o.doneness] ?? GLASS.navy).setPosition(9, 13.5);
    v.lines[2].setText(o.seasoning).setTint(GLASS.navy).setPosition(20, 26.2);
    v.lines[3].setText(o.topping).setTint(GLASS.navy).setPosition(20, 37.7);
    v.badge.setVisible(craving);
    const cooking = guest.status === 'cooking';
    const msg = cooking ? 'Double-click to serve' : guest.status === 'waiting' ? 'Click to cook' : '';
    v.status.setText(msg).setTint(cooking ? GLASS.gold : GLASS.white);
    if (msg) {
      const w = v.status.width + 12;
      glassPill(v.statusG, -w / 2, 0, w, 11, { tone: cooking ? 'navy' : 'deep', shadow: false, alpha: 0.95 });
    }
  }

  /**
   * True when this click is the second of a double-click on the same fish. Both clicks must land on
   * the same grilling fish (via its slot or its guest), so the click that puts a fish on the grill
   * can never count toward serving it.
   */
  private isDoubleClick(key: string): boolean {
    const now = this.game.loop.time;
    const double = this.lastTap.key === key && now - this.lastTap.at <= DOUBLE_CLICK_MS;
    this.lastTap = double ? { key: '', at: -1e9 } : { key, at: now };
    return double;
  }

  private tapKey(slot: number): string { return `fish-${this.grill.slots[slot].fish?.id ?? -1}`; }

  /** Single click selects a grilling fish; double-click plates and serves it. */
  private clickSlot(i: number) {
    if (!this.grill.slots[i]?.fish) { this.select(i); return; }
    if (this.isDoubleClick(this.tapKey(i))) { this.serve(i); return; }
    this.select(i);
  }

  private clickSeat(i: number) {
    const guest = this.seats[i];
    if (!guest || guest.status === 'leaving') return;
    const slot = this.grill.slots.findIndex((s) => s.seat === i && s.fish);
    if (slot >= 0) {
      // Single click on a guest whose fish is cooking just selects it (safe); a double-click serves.
      if (this.isDoubleClick(this.tapKey(slot))) this.serve(slot);
      else this.select(slot);
      return;
    }
    const placed = this.grill.place(guest.fish, i);
    if (placed < 0) { this.flash('The grill is full. Serve a fish first.', COLORS.red); return; }
    this.lastTap = { key: '', at: -1e9 };
    guest.status = 'cooking';
    const img = this.add.image(SLOT_X[placed], GRATE_Y - 2, fishTexture(guest.fish.species)).setScale(guest.fish.tier >= 4 ? 0.9 : 1.2);
    this.fishOnGrill[placed] = img;
    this.grillG.setDepth(0); img.setDepth(1);
    this.select(placed);
    this.refreshSeat(i);
  }

  private serve(slotIdx: number) {
    const slot = this.grill.slots[slotIdx];
    if (!slot.fish) return;
    const seat = slot.seat;
    const guest = this.seats[seat]!;
    const done = donenessOf(slot.cook);
    // Guard against accidental serves: a fish must reach at least Light Sear before it can leave the grill.
    if (done === 'Raw') {
      this.flash(this.grill.lidClosed ? 'Still raw under that lid. Keep cooking.' : 'Still raw! Cook it to at least Light Sear.', COLORS.red);
      return;
    }
    const fish = slot.fish;
    const burnt = done === 'Burnt';
    const acc = accuracy({ tier: fish.tier, species: fish.species, doneness: done, seasoning: slot.seasoning, topping: slot.topping }, guest.order);
    const craving = state.isCraving(fish.tier);
    // Perfect-plate streak: plate 2 of a streak earns +10%, plate 3 +20%, and so on. Any miss resets it.
    const perfect = acc >= PERFECT_ACCURACY;
    this.streak = perfect ? this.streak + 1 : 0;
    const streakBonus = perfect ? (this.streak - 1) * STREAK_BONUS_PER_PLATE : 0;
    const pay = Math.round(payout(fish.species, acc, craving, done) * (1 + streakBonus));
    state.served.push({ tier: fish.tier, species: fish.species, accuracy: acc, payout: pay, craving, doneness: done, targetDoneness: guest.order.doneness, streak: this.streak });
    this.earnings += pay;
    const awards = recordPlate(pay, perfect);
    this.grill.take(slotIdx);
    this.fishOnGrill[slotIdx]?.destroy();
    this.fishOnGrill[slotIdx] = null;
    if (this.selected === slotIdx) this.selected = -1;

    guest.status = 'leaving';
    this.seats[seat] = null;
    this.refreshSeat(seat);
    const v = this.seatViews[seat];

    // Plate it: the fish flies from the grill to its guest, then the rating pops.
    const plate = this.add.container(SLOT_X[slotIdx], GRATE_Y - 2).setDepth(35);
    const pg = this.add.graphics();
    pg.fillStyle(PALETTE.basaltDark).fillEllipse(0, 4, 30, 9);
    pg.fillStyle(0xf4ecd8).fillEllipse(0, 3, 28, 7);
    const pf = this.add.image(0, 0, fishTexture(fish.species)).setTint(DONENESS_TINT[done]).setScale(fish.tier >= 4 ? 0.8 : 1);
    plate.add([pg, pf]);
    const tx = v.sprite.x, ty = v.sprite.y - 26;
    const sx = plate.x, sy = plate.y;
    this.tweens.addCounter({
      from: 0, to: 1, duration: SERVE_FLY_MS, ease: 'Sine.easeInOut',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        plate.setPosition(Phaser.Math.Linear(sx, tx, t), Phaser.Math.Linear(sy, ty, t) - Math.sin(t * Math.PI) * 26);
      },
      onComplete: () => {
        plate.destroy();
        this.ratePlate(seat, { acc, pay, perfect, burnt, streakBonus });
        showAwards(this, awards);
      },
    });
  }

  /** Rating popup over the guest once their plate lands, then they leave and the seat refills. */
  private ratePlate(seat: number, r: { acc: number; pay: number; perfect: boolean; burnt: boolean; streakBonus: number }) {
    const v = this.seatViews[seat];
    const { acc, pay, perfect, burnt, streakBonus } = r;
    const mood = burnt ? 'Burnt!' : perfect ? 'Perfect!' : acc >= 0.85 ? 'Great' : acc >= 0.6 ? 'Nice' : acc >= 0.35 ? 'Hmm...' : 'Yikes';
    const moodColor = burnt ? GLASS.coralHi : acc >= 0.6 ? COLORS.green : acc >= 0.35 ? GLASS.gold : GLASS.coralHi;
    const line2 = burnt ? '\nno pay, rating down' : streakBonus > 0 ? `\nstreak +${Math.round(streakBonus * 100)}%` : '';
    // Mood + payout on a small navy glass card that floats up and fades.
    const pop = this.add.container(v.sprite.x, 72).setDepth(30);
    const pt = text(this, 0, 0, `${mood} +${money(pay)}${line2}`, { origin: [0.5, 0.5], color: moodColor, align: 1, bold: true });
    const pw = pt.width + 12, ph = pt.height + 5;
    const pbg = this.add.graphics();
    glassPanel(pbg, -pw / 2, -ph / 2, pw, ph, { tone: 'navy', radius: Math.min(ph / 2, 6) });
    pop.add([pbg, pt]);
    this.tweens.add({ targets: pop, y: 40, alpha: 0, duration: 1400, delay: burnt ? 900 : 400, onComplete: () => pop.destroy() });
    if (burnt) {
      audio.snap();
      this.cameras.main.shake(120, 0.004);
      this.tweens.add({ targets: v.sprite, angle: { from: -8, to: 8 }, duration: 70, yoyo: true, repeat: 3, onComplete: () => v.sprite.setAngle(0) });
    } else {
      audio.coin();
    }
    if (perfect) this.perfectStamp(v.sprite.x, v.sprite.y - 30);
    this.tweens.add({
      targets: v.sprite, alpha: 0, x: v.sprite.x + 30, duration: 500, delay: burnt ? 700 : 500,
      onComplete: () => { v.sprite.setVisible(false).setX(this.seatX(seat) + 75); this.time.delayedCall(500, () => this.seatNext(seat)); },
    });
  }

  /** "PERFECT!" stamp slams onto the screen with a coin burst from the guest. */
  private perfectStamp(x: number, y: number) {
    audio.perfect();
    this.coinFx.explode(16, x, y);
    // Gold glass pill stamp. `scale: 3` is the font size, so the slam tweens object scale 2 -> 1.
    const stamp = this.add.container(248, 86).setDepth(45);
    const st = text(this, 0, 0, 'Perfect!', { scale: 3, color: GLASS.navy, origin: [0.5, 0.5], shadow: false, bold: true });
    const sw = st.width + 22, sh = 30;
    const sg = this.add.graphics();
    sg.fillStyle(GLASS.shadow, 0.3).fillRoundedRect(-sw / 2, -sh / 2 + 2, sw, sh, sh / 2);
    sg.fillStyle(GLASS.gold, 0.96).fillRoundedRect(-sw / 2, -sh / 2, sw, sh, sh / 2);
    sg.fillStyle(0xffffff, 0.4).fillRoundedRect(-sw / 2 + 1, -sh / 2 + 1, sw - 2, sh * 0.45, { tl: sh / 2 - 1, tr: sh / 2 - 1, bl: 0, br: 0 });
    sg.lineStyle(1, 0xffffff, 0.85).strokeRoundedRect(-sw / 2, -sh / 2, sw, sh, sh / 2);
    stamp.add([sg, st]);
    stamp.setAngle(-6).setScale(2).setAlpha(0);
    this.tweens.add({ targets: stamp, scale: 1, alpha: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: stamp, alpha: 0, y: 70, duration: 400, delay: 750, onComplete: () => stamp.destroy() });
    this.cameras.main.shake(90, 0.004);
  }

  // ---------- grill controls ----------
  private toggleLid() {
    if (!this.lidBtn) return;
    this.grill.lidClosed = !this.grill.lidClosed;
    this.lidBtn.setLabel(this.grill.lidClosed ? 'Open lid' : 'Close lid');
    this.lidBtn.setSelected(this.grill.lidClosed);
    audio.lid(!this.grill.lidClosed);
  }

  private select(i: number) {
    this.selected = this.grill.slots[i]?.fish ? i : -1;
  }

  private applySeasoning(i: number) {
    if (this.selected < 0) { this.flash('Select a fish on the grill first.', GLASS.gold); return; }
    this.grill.slots[this.selected].seasoning = SEASONINGS[i];
  }

  private applyTopping(i: number) {
    if (this.selected < 0) { this.flash('Select a fish on the grill first.', GLASS.gold); return; }
    this.grill.slots[this.selected].topping = TOPPINGS[i];
  }

  private flash(msg: string, color: number) {
    this.hud.hint.setText(msg).setTint(color);
    this.flashUntil = this.time.now + 1600;
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.ending = true;
    if (this.grillReady) this.closeBtn.setEnabled(false);
    audio.stopLoops();
    state.unserved = this.queue.length + this.seats.filter((s) => s).length;
    goTo(this, 'NightSummary');
  }

  // ---------- loop ----------
  update(_t: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.elapsed += dt;
    this.bulbs.forEach((l, i) => l.setAlpha(0.7 + 0.3 * Math.sin(this.elapsed * 2 + i * 1.3)));
    if (!this.grillReady || this.pause?.paused) return;
    this.grill.update(dt);
    const onGrill = this.grill.slots.filter((sl) => sl.fish).length;
    const heat01 = (this.grill.temp - GRILL.tempMin) / (GRILL.tempMax - GRILL.tempMin);
    audio.setSizzle(this.ending ? 0 : (0.15 + heat01 * 0.85) * (onGrill ? 0.4 + onGrill * 0.2 : 0.25), this.grill.lidClosed);
    this.drawGrill();
    this.updateSmoke(dt);

    const heat = (this.grill.temp - GRILL.tempMin) / (GRILL.tempMax - GRILL.tempMin);
    this.flames.forEach((f, i) => {
      f.setScale(1, 0.6 + heat * 1.2 + 0.25 * Math.sin(this.elapsed * 12 + i * 2)).setAlpha(0.5 + heat * 0.5);
      f.setVisible(!this.grill.lidClosed);
    });
    this.tempText.setText(`${this.grill.tempC}°C`);
    this.lidState.setText(this.grill.lidClosed ? 'Lid closed: hot' : 'Lid open: cooling');

    const sel = this.selected >= 0 ? this.grill.slots[this.selected] : null;
    // Chips stay clickable without a selection (the click explains what to do) but sit back at 55%.
    this.seasonBtns.forEach((b, i) => { b.setSelected(!!sel && sel.seasoning === SEASONINGS[i]); b.container.setAlpha(sel ? 1 : 0.55); });
    this.toppingBtns.forEach((b, i) => { b.setSelected(!!sel && sel.topping === TOPPINGS[i]); b.container.setAlpha(sel ? 1 : 0.55); });
    this.serveBtn.setEnabled(!!sel);

    const servedCount = state.served.length;
    this.hud.earn.setText(`${money(this.earnings)} tonight`);
    this.hud.served.setText(`Served ${servedCount}/${this.total}`);
    this.hud.queue.setText(this.queue.length ? `${this.queue.length} more in line` : 'Line is empty');
    this.hud.streak.setText(this.streak >= 2 ? `Streak x${this.streak} +${Math.round((this.streak - 1) * STREAK_BONUS_PER_PLATE * 100)}%`
      : this.streak === 1 ? 'Streak x1' : 'Streak: none').setTint(this.streak >= 1 ? GLASS.gold : DIM_ON_DEEP);
    const allDone = servedCount === this.total;
    this.closeBtn.setLabel(allDone ? 'End the night' : 'Close up');
    // Every fish in the cooler has been cooked and served: wrap up the night automatically.
    if (allDone && !this.ending) {
      this.ending = true;
      this.time.delayedCall(AUTO_END_NIGHT_DELAY * 1000, () => this.finish());
    }
    // Bottom hint: scaled with the UI but never wider than the gap between the corner buttons.
    if (this.time.now > this.flashUntil) {
      this.hud.hint.setTint(GLASS.white);
      this.hud.hint.setText(allDone ? 'Everyone is fed. Closing up the grill...'
        : sel ? 'Season, top, then Serve. Double-click a fish or its guest to serve fast.'
          : 'Click a guest to put their fish on the grill.');
    }
    this.layoutHint();
  }

  /** Bottom hint on a deep glass pill, scaled with the UI but never wider than the gap between the corner buttons. */
  private layoutHint() {
    const h = this.hud.hint;
    const hw = h.width || 1;
    const k = Math.min(this.hintScale, (GAME_WIDTH - 2 * (10 + 18 * this.hintScale)) / (hw + 14));
    h.setScale(k).setY(GAME_HEIGHT - 3 - 6.5 * k);
    const key = `${h.text}|${k}`;
    if (key === this.hintKey) return;
    this.hintKey = key;
    this.hintG.clear();
    const w = (hw + 14) * k, ph = 12 * k;
    glassPill(this.hintG, GAME_WIDTH / 2 - w / 2, h.y - ph / 2, w, ph, { tone: 'navy', alpha: 0.85, shadow: false });
  }

  private drawGrill() {
    const g = this.grillG;
    g.clear();
    const left = 124, right = 372;
    // Body + legs (basalt-black kettle)
    g.fillStyle(0x1a161e).fillRect(left + 10, GRATE_Y + 14, right - left - 20, 40);
    g.fillStyle(0x2a2630).fillRect(left + 10, GRATE_Y + 14, right - left - 20, 3);
    g.fillStyle(0x1a161e).fillRect(left + 20, GRATE_Y + 54, 4, 6).fillRect(right - 24, GRATE_Y + 54, 4, 6);
    // Grate
    g.fillStyle(0x4a4352).fillRect(left, GRATE_Y + 8, right - left, 4);
    for (let x = left; x < right; x += 6) g.fillStyle(0x6a6372).fillRect(x, GRATE_Y + 8, 2, 4);

    for (let i = 0; i < 3; i++) {
      const s = this.grill.slots[i];
      const img = this.fishOnGrill[i];
      const cx = SLOT_X[i];
      const label = this.slotLabels[i];
      if (img && s.fish) {
        const d = donenessOf(s.cook);
        img.setTint(DONENESS_TINT[d]).setVisible(!this.grill.lidClosed);
        img.y = GRATE_Y + 3 + (s.cook > 5 ? Math.round(Math.sin(this.elapsed * 20 + i) * 0.6) : 0);
        g.fillStyle(SEAT_COLORS[s.seat]).fillRect(cx - 36, GRATE_Y - 18, 3, 6);
        if (!this.grill.lidClosed) {
          // Exact cook bar, segmented by doneness thresholds.
          const bw = 64, bx = cx - bw / 2, by = GRATE_Y + 18;
          g.fillStyle(GLASS.navy, 0.85).fillRoundedRect(bx - 2, by - 1.5, bw + 4, 7, 3.5);
          DONENESS.forEach((stage, k) => {
            const a = DONENESS_THRESHOLDS[stage] / 100;
            const b = k + 1 < DONENESS.length ? DONENESS_THRESHOLDS[DONENESS[k + 1]] / 100 : 1;
            g.fillStyle(DONENESS_BAR_COLORS[stage]).fillRect(Math.round(bx + a * bw), by, Math.ceil((b - a) * bw), 4);
          });
          const mx = Math.round(bx + (s.cook / 100) * bw);
          g.fillStyle(0xffffff, 0.35).fillRect(bx, by, bw, 1);
          g.fillStyle(GLASS.navy).fillRoundedRect(mx - 2, by - 3.5, 4, 11, 2);
          g.fillStyle(0xffffff).fillRoundedRect(mx - 1, by - 2.5, 2, 9, 1);
          label.setText(`${d}\n${s.seasoning === 'Plain' ? '' : s.seasoning}`).setY(GRATE_Y + 26).setTint(d === 'Burnt' || d === 'Raw' ? GLASS.coralHi : GLASS.white);
        } else {
          label.setText('').setY(GRATE_Y + 26);
        }
        if (this.selected === i) {
          g.lineStyle(1, GLASS.tealHi, 1);
          g.strokeRoundedRect(cx - 38.5, GRATE_Y - 20.5, 77, 34, 5);
          g.fillStyle(GLASS.tealHi, 0.12).fillRoundedRect(cx - 38.5, GRATE_Y - 20.5, 77, 34, 5);
        }
      } else {
        label.setText(this.grill.lidClosed ? '' : 'empty').setY(GRATE_Y - 4).setTint(DIM_ON_DEEP);
      }
    }

    if (this.grill.lidClosed) {
      // Domed lid: hides fish and bars entirely.
      const top = GRATE_Y - 28;
      g.fillStyle(0x141018).fillRect(left - 1, top - 1, right - left + 2, 40);
      g.fillStyle(PALETTE.tangerineDark).fillRect(left, top + 4, right - left, 34);
      g.fillStyle(PALETTE.tangerineDark).fillRect(left + 6, top, right - left - 12, 4);
      g.fillStyle(PALETTE.tangerine).fillRect(left + 6, top, right - left - 12, 2);
      g.fillStyle(0xffc070).fillRect(left + 10, top + 6, right - left - 20, 1);
      for (const cx of SLOT_X) g.fillStyle(0x141018).fillRect(cx - 6, top + 10, 12, 2).fillRect(cx - 6, top + 14, 12, 2);
      g.fillStyle(0x141018).fillRect(232, top - 5, 32, 4);
      g.fillStyle(0x8a5a34).fillRect(234, top - 4, 28, 2);
    } else {
      // Lid propped open at the back.
      g.fillStyle(0x141018).fillRect(left - 1, GRATE_Y - 30, right - left + 2, 5);
      g.fillStyle(PALETTE.tangerineDark).fillRect(left, GRATE_Y - 29, right - left, 3);
    }

    // Thermometer (drawn in the right panel's local coordinates)
    const g2 = this.thermoG;
    g2.clear();
    // Glass tube with a colored column, tick marks and a bulb.
    const tx = -84, ty = 8, th = 54;
    const frac = (this.grill.temp - GRILL.tempMin) / (GRILL.tempMax - GRILL.tempMin);
    g2.fillStyle(GLASS.navy, 0.7).fillRoundedRect(tx - 4.5, ty - 2, 10, th + 4, 5);
    g2.fillStyle(GLASS.ice, 0.9).fillRoundedRect(tx - 3, ty - 1, 7, th + 2, 3.5);
    const fh = Math.round(th * Phaser.Math.Clamp(frac, 0, 1));
    const hot = frac > 0.75 ? GLASS.coral : frac > 0.45 ? PALETTE.tangerine : GLASS.gold;
    if (fh > 0) g2.fillStyle(hot).fillRoundedRect(tx - 1.5, ty + th - fh, 4, fh + 2, 2);
    g2.fillStyle(GLASS.navy, 0.7).fillCircle(tx + 0.5, ty + th + 5, 6.5);
    g2.fillStyle(hot).fillCircle(tx + 0.5, ty + th + 5, 5);
    g2.fillStyle(0xffffff, 0.6).fillCircle(tx - 1, ty + th + 3.5, 1.5);
    g2.fillStyle(0xffffff, 0.5).fillRect(tx - 2, ty, 1, th);
    for (let k = 0; k <= 4; k++) g2.fillStyle(0xffffff, 0.7).fillRect(tx + 6.5, ty + Math.round((th * k) / 4), 3, 0.5);
  }

  private updateSmoke(dt: number) {
    const closed = this.grill.lidClosed;
    const heat = (this.grill.temp - GRILL.tempMin) / (GRILL.tempMax - GRILL.tempMin);
    for (let i = 0; i < 3; i++) {
      const s = this.grill.slots[i];
      if (!s.fish) continue;
      const d = donenessOf(s.cook);
      const stageIdx = DONENESS.indexOf(d);
      // Smoke gets thicker and darker as the fish cooks: the main readout with the lid closed.
      const rate = (2 + stageIdx * 3 + heat * 4) * (closed ? 1.4 : 0.6);
      this.emitAcc[i] += rate * dt;
      while (this.emitAcc[i] >= 1) {
        this.emitAcc[i] -= 1;
        const shade = [0xffffff, 0xe8e8e8, 0xb8b4b0, 0x6a6668, 0x2a2628][stageIdx];
        const y = closed ? GRATE_Y - 18 : GRATE_Y - 2;
        const p = this.add.image(SLOT_X[i] + Phaser.Math.Between(-8, 8), y, 'smoke').setTint(shade).setAlpha(0.6).setDepth(5).setScale(0.6);
        this.puffs.push({ s: p, vx: Phaser.Math.FloatBetween(-5, 5), vy: Phaser.Math.FloatBetween(-22, -12), life: 0, max: Phaser.Math.FloatBetween(1.2, 2) });
        if (heat > 0.5 && Math.random() < heat * 0.6) {
          const sp = this.add.image(SLOT_X[i] + Phaser.Math.Between(-12, 12), y + 4, 'px').setTint(Math.random() < 0.5 ? PALETTE.canola : PALETTE.tangerine).setDepth(6);
          this.puffs.push({ s: sp, vx: Phaser.Math.FloatBetween(-20, 20), vy: Phaser.Math.FloatBetween(-40, -20), life: 0, max: 0.4 });
        }
      }
    }
    this.puffs = this.puffs.filter((p) => {
      p.life += dt;
      p.s.x += p.vx * dt; p.s.y += p.vy * dt;
      const t = p.life / p.max;
      p.s.setAlpha((1 - t) * 0.6);
      if (p.s.texture.key === 'smoke') p.s.setScale(0.6 + t * 1.2);
      if (t >= 1) { p.s.destroy(); return false; }
      return true;
    });
  }
}
