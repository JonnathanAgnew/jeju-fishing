// Night cycle, Location 1: Beach Grill. Three grill slots, up to three seated guests, no patience timers.
import Phaser from 'phaser';
import {
  AUTO_END_NIGHT_DELAY, DONENESS, DOUBLE_CLICK_MS, SERVE_FLY_MS, DONENESS_THRESHOLDS, GRILL, MAX_SEATED_CUSTOMERS, ORDERABLE_DONENESS, PERFECT_ACCURACY,
  SEASONINGS, SEASONING_COLORS, SEASONING_WEIGHTS, STREAK_BONUS_PER_PLATE, TOPPINGS, TOPPING_COLORS, TOPPING_WEIGHTS, type Doneness,
} from '../config/cookingData';
import { fishTexture, speciesById } from '../config/fishData';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { state, type CaughtFish } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { GrillMinigame, donenessOf } from '../systems/GrillMinigame';
import { recordPlate } from '../systems/JournalSystem';
import { makeAvatar } from '../ui/avatarArt';
import { showAwards } from '../ui/milestonePopup';
import { accuracy, payout, type Order } from '../systems/RatingSystem';
import { PauseMenu } from '../ui/PauseMenu';
import { fitScale, onUiScale } from '../ui/uiScale';
import { button, goTo, money, onKey, stonePanel, text, type Button } from '../ui/widgets';

interface Guest { order: Order; fish: CaughtFish; tex: string; status: 'waiting' | 'cooking' | 'leaving'; }
interface SeatView {
  ticketG: Phaser.GameObjects.Graphics; lines: Phaser.GameObjects.BitmapText[]; sprite: Phaser.GameObjects.Image;
  status: Phaser.GameObjects.BitmapText; ticket: Phaser.GameObjects.Container; badge: Phaser.GameObjects.BitmapText;
}
interface Puff { s: Phaser.GameObjects.Image; vx: number; vy: number; life: number; max: number; }

const SEAT_COLORS = [PALETTE.turquoise, PALETTE.tangerine, 0xe86a8a];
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
  private slotLabels: Phaser.GameObjects.BitmapText[] = [];
  private flames: Phaser.GameObjects.Image[] = [];
  private puffs: Puff[] = [];
  private emitAcc = [0, 0, 0];
  private tempText!: Phaser.GameObjects.BitmapText;
  private leftG!: Phaser.GameObjects.Container;
  private rightG!: Phaser.GameObjects.Container;
  private rowsG!: Phaser.GameObjects.Container;
  private thermoG!: Phaser.GameObjects.Graphics;
  private hud!: {
    earn: Phaser.GameObjects.BitmapText; served: Phaser.GameObjects.BitmapText; queue: Phaser.GameObjects.BitmapText;
    streak: Phaser.GameObjects.BitmapText; hint: Phaser.GameObjects.BitmapText;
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
    stonePanel(pg, 0, 0, 110, 80, PALETTE.basalt, 0.92);
    const night = text(this, 6, 4, `Night ${state.day}`, { color: PALETTE.tangerine });
    const earn = text(this, 6, 14, '', { color: PALETTE.canola });
    const served = text(this, 6, 24, '', { color: PALETTE.foam });
    const queue = text(this, 6, 34, '', { color: COLORS.dim });
    const streak = text(this, 6, 45, '', { color: COLORS.dim });
    this.leftG.add([pg, night, earn, served, queue, streak]);
    const hint = text(this, GAME_WIDTH / 2, GAME_HEIGHT - 8, '', { color: PALETTE.foam, origin: [0.5, 0.5] });
    this.hud = { earn, served, queue, streak, hint };
  }

  private makeSeats() {
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      const x = this.seatX(i);
      const ticketG = this.add.graphics();
      // Order ticket: its own container (local 120x50) so UI Scale can resize it over the guest.
      const ticket = this.add.container(x, 14);
      const lines = [0, 1, 2, 3].map(() => text(this, 0, 0, '', { shadow: false }));
      const badge = text(this, 105, 2, 'x2', { color: PALETTE.basaltDark, shadow: false }).setVisible(false);
      ticket.add([ticketG, ...lines, badge]);
      const sprite = this.add.image(x + 75, 112, 'cust-0').setOrigin(0.5, 1).setScale(2).setVisible(false);
      const status = text(this, x + 75, 67, '', { origin: [0.5, 0], color: PALETTE.foam });
      const zone = this.add.zone(x + 75, 62, 150, 96).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.clickSeat(i));
      this.seatViews.push({ ticketG, lines, sprite, status, ticket, badge });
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
      this.slotLabels.push(text(this, SLOT_X[i], 176, '', { origin: [0.5, 0], color: PALETTE.foam }));
    }
  }

  private makeControls() {
    // Thermometer + lid on the right: a group anchored top-right at (476, 122) for UI Scale.
    this.rightG = this.add.container(GAME_WIDTH - 4, 122);
    const pg = this.add.graphics();
    stonePanel(pg, -96, 0, 96, 80, PALETTE.basalt, 0.92);
    this.thermoG = this.add.graphics();
    this.tempText = text(this, -48, 6, '', { origin: [0.5, 0], color: PALETTE.foam });
    this.lidBtn = button(this, -70, 20, 64, 18, 'Close lid', () => this.toggleLid());
    this.serveBtn = button(this, -70, 42, 64, 18, 'Serve', () => { if (this.selected >= 0) this.serve(this.selected); });
    this.rightG.add([pg, this.thermoG, this.tempText, this.lidBtn.container, this.serveBtn.container]);
    this.closeBtn = button(this, 6, 60, 98, 16, 'Close up', () => this.finish());
    this.leftG.add(this.closeBtn.container);

    const bw = 92, gap = 2.5;
    this.rowsG = this.add.container(6, 208);
    SEASONINGS.forEach((s, i) => this.seasonBtns.push(button(this, i * (bw + gap), 0, bw, 16, s, () => this.applySeasoning(i), { color: PALETTE.foam, swatch: SEASONING_COLORS[s] })));
    TOPPINGS.forEach((t, i) => this.toppingBtns.push(button(this, i * (bw + gap), 20, bw, 16, t, () => this.applyTopping(i), { color: PALETTE.foam, swatch: TOPPING_COLORS[t] })));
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
    stonePanel(g, GAME_WIDTH / 2 - 130, 90, 260, 80);
    text(this, GAME_WIDTH / 2, 104, 'The cooler is empty', { scale: 2, origin: [0.5, 0.5], color: PALETTE.tangerine });
    text(this, GAME_WIDTH / 2, 124, 'No fish, no grill tonight. Catch more tomorrow.', { origin: [0.5, 0.5], color: PALETTE.foam });
    button(this, GAME_WIDTH / 2 - 60, 142, 120, 18, 'See the reviews', () => this.finish());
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
    this.rowsG.setScale(rows).setPosition(GAME_WIDTH / 2 - 234 * rows, 244 - 36 * rows);
    const t = fitScale(s, 120, 50, 154);
    const top = Math.round(14 - (t - 1) * 30);
    this.seatViews.forEach((v, i) => {
      const cx = this.seatX(i) + 75;
      v.ticket.setScale(t).setPosition(Math.round(cx - 60 * t), top);
      v.status.setScale(t).setY(Math.round(top + 50 * t + 3));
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
    if (!guest) {
      v.badge.setVisible(false);
      v.lines.forEach((l) => l.setText(''));
      v.status.setText('');
      return;
    }
    const o = guest.order;
    const craving = state.isCraving(o.tier);
    // Paper ticket with a seat-colored tab (local coordinates inside the ticket container).
    const g = v.ticketG;
    g.fillStyle(PALETTE.basaltDark).fillRect(0, 0, 120, 50);
    g.fillStyle(0xf4ecd8).fillRect(1, 1, 118, 48);
    g.fillStyle(SEAT_COLORS[i]).fillRect(1, 1, 3, 48);
    g.fillStyle(PALETTE.basaltDark).fillRect(8, 26, 7, 7).fillRect(8, 37, 7, 7);
    g.fillStyle(SEASONING_COLORS[o.seasoning]).fillRect(9, 27, 5, 5);
    g.fillStyle(TOPPING_COLORS[o.topping]).fillRect(9, 38, 5, 5);
    if (craving) g.fillStyle(PALETTE.canola).fillRect(103, 1, 16, 10);
    const ink = 0x2a2630;
    v.lines[0].setText(speciesById(o.species).shortName).setTint(ink).setPosition(8, 4);
    v.lines[1].setText(o.doneness).setTint(0xb8461a).setPosition(8, 15);
    v.lines[2].setText(o.seasoning).setTint(ink).setPosition(19, 26);
    v.lines[3].setText(o.topping).setTint(ink).setPosition(19, 37);
    v.badge.setVisible(craving);
    v.status.setText(guest.status === 'cooking' ? 'Double-click to serve' : guest.status === 'waiting' ? 'Click to cook' : '');
    v.status.setTint(guest.status === 'cooking' ? PALETTE.canola : PALETTE.foam);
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
    const moodColor = burnt ? COLORS.red : acc >= 0.6 ? COLORS.green : acc >= 0.35 ? PALETTE.canola : COLORS.red;
    const line2 = burnt ? '\nno pay, rating down' : streakBonus > 0 ? `\nstreak +${Math.round(streakBonus * 100)}%` : '';
    const pop = text(this, v.sprite.x, 72, `${mood} +${money(pay)}${line2}`, { origin: [0.5, 0.5], color: moodColor, depth: 30, align: 1 });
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
    const stamp = text(this, 248, 86, 'PERFECT!', { scale: 3, color: PALETTE.canola, origin: [0.5, 0.5], depth: 45 });
    stamp.setAngle(-8).setScale(6).setAlpha(0);
    this.tweens.add({ targets: stamp, scale: 3, alpha: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: stamp, alpha: 0, y: 70, duration: 400, delay: 750, onComplete: () => stamp.destroy() });
    this.cameras.main.shake(90, 0.004);
  }

  // ---------- grill controls ----------
  private toggleLid() {
    if (!this.lidBtn) return;
    this.grill.lidClosed = !this.grill.lidClosed;
    this.lidBtn.setLabel(this.grill.lidClosed ? 'Open lid' : 'Close lid');
    audio.lid(!this.grill.lidClosed);
  }

  private select(i: number) {
    this.selected = this.grill.slots[i]?.fish ? i : -1;
  }

  private applySeasoning(i: number) {
    if (this.selected < 0) { this.flash('Select a fish on the grill first.', PALETTE.canola); return; }
    this.grill.slots[this.selected].seasoning = SEASONINGS[i];
  }

  private applyTopping(i: number) {
    if (this.selected < 0) { this.flash('Select a fish on the grill first.', PALETTE.canola); return; }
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
    this.tempText.setText(`${this.grill.tempC}\`C`);

    const sel = this.selected >= 0 ? this.grill.slots[this.selected] : null;
    this.seasonBtns.forEach((b, i) => { b.setSelected(!!sel && sel.seasoning === SEASONINGS[i]); b.setEnabled(!!sel); });
    this.toppingBtns.forEach((b, i) => { b.setSelected(!!sel && sel.topping === TOPPINGS[i]); b.setEnabled(!!sel); });
    this.serveBtn.setEnabled(!!sel);

    const servedCount = state.served.length;
    this.hud.earn.setText(`${money(this.earnings)} tonight`);
    this.hud.served.setText(`Served ${servedCount}/${this.total}`);
    this.hud.queue.setText(this.queue.length ? `${this.queue.length} more in line` : 'Line is empty');
    this.hud.streak.setText(this.streak >= 2 ? `Streak x${this.streak} +${Math.round((this.streak - 1) * STREAK_BONUS_PER_PLATE * 100)}%`
      : this.streak === 1 ? 'Streak x1' : 'Streak: none').setTint(this.streak >= 1 ? PALETTE.canola : COLORS.dim);
    const allDone = servedCount === this.total;
    this.closeBtn.setLabel(allDone ? 'End the night' : 'Close up');
    // Every fish in the cooler has been cooked and served: wrap up the night automatically.
    if (allDone && !this.ending) {
      this.ending = true;
      this.time.delayedCall(AUTO_END_NIGHT_DELAY * 1000, () => this.finish());
    }
    // Bottom hint: scaled with the UI but never wider than the gap between the corner buttons.
    const hw = this.hud.hint.width / (this.hud.hint.scaleX || 1) || 1;
    this.hud.hint.setScale(Math.min(this.hintScale, (GAME_WIDTH - 2 * (8 + 18 * this.hintScale)) / hw));
    this.hud.hint.setY(GAME_HEIGHT - 4 - 5 * this.hud.hint.scaleY);
    if (this.time.now > this.flashUntil) {
      this.hud.hint.setTint(PALETTE.foam);
      this.hud.hint.setText(allDone ? 'Everyone is fed. Closing up the grill...'
        : sel ? 'Season, top, then Serve. Double-click a fish or its guest to serve fast.'
          : 'Click a guest to put their fish on the grill.');
    }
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
          g.fillStyle(PALETTE.basaltDark).fillRect(bx - 1, by - 1, bw + 2, 6);
          DONENESS.forEach((stage, k) => {
            const a = DONENESS_THRESHOLDS[stage] / 100;
            const b = k + 1 < DONENESS.length ? DONENESS_THRESHOLDS[DONENESS[k + 1]] / 100 : 1;
            g.fillStyle(DONENESS_BAR_COLORS[stage]).fillRect(Math.round(bx + a * bw), by, Math.ceil((b - a) * bw), 4);
          });
          const mx = Math.round(bx + (s.cook / 100) * bw);
          g.fillStyle(0xffffff).fillRect(mx - 1, by - 3, 2, 10);
          label.setText(`${d}\n${s.seasoning === 'Plain' ? '' : s.seasoning}`).setY(GRATE_Y + 26).setTint(d === 'Burnt' || d === 'Raw' ? COLORS.red : PALETTE.foam);
        } else {
          label.setText('').setY(GRATE_Y + 26);
        }
        if (this.selected === i) {
          g.lineStyle(1, PALETTE.turquoise);
          g.strokeRect(cx - 38.5, GRATE_Y - 20.5, 77, 34);
        }
      } else {
        label.setText(this.grill.lidClosed ? '' : 'empty').setY(GRATE_Y - 4).setTint(COLORS.dim);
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
    const tx = -84, ty = 18, th = 44;
    const frac = (this.grill.temp - GRILL.tempMin) / (GRILL.tempMax - GRILL.tempMin);
    g2.fillStyle(PALETTE.basaltDark).fillRect(tx - 4, ty - 2, 9, th + 4);
    g2.fillStyle(0xeaf4ef).fillRect(tx - 3, ty - 1, 7, th + 2);
    const fh = Math.round(th * Phaser.Math.Clamp(frac, 0, 1));
    g2.fillStyle(frac > 0.75 ? 0xe0402a : frac > 0.45 ? PALETTE.tangerine : PALETTE.canola).fillRect(tx - 2, ty + th - fh, 5, fh);
    g2.fillStyle(0xe0402a).fillCircle(tx + 0.5, ty + th + 5, 5);
    for (let k = 0; k <= 4; k++) g2.fillStyle(PALETTE.basaltLight).fillRect(tx + 6, ty + Math.round((th * k) / 4), 3, 1);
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
