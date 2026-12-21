// Night cycle, Location 1: Beach Grill. Three grill slots, up to three seated guests, no patience timers.
// The moonlit charcoal shack is pixel art on the canvas (src/ui/cooking/shackArt.ts); guests, grates,
// fish, cook bars and plate FX stay in Phaser. The HUD, order tickets, temperature gauge, lid toggle
// and seasoning/topping trays are HTML "Moonlit Ember Glass" (src/ui/dom/cookingOverlay.ts).
import Phaser from 'phaser';
import {
  AUTO_END_NIGHT_DELAY, DONENESS, DOUBLE_CLICK_MS, SERVE_FLY_MS, DONENESS_THRESHOLDS, GRILL, MAX_SEATED_CUSTOMERS, ORDERABLE_DONENESS, PERFECT_ACCURACY,
  SEASONINGS, SEASONING_COLORS, SEASONING_WEIGHTS, STREAK_BONUS_PER_PLATE, TIGHT_PACK_TIP, TOPPINGS, TOPPING_COLORS, TOPPING_WEIGHTS, type Doneness,
} from '../config/cookingData';
import { fishTexture, speciesById } from '../config/fishData';
import { GLASS, PALETTE } from '../config/gameConfig';
import { state, type CaughtFish } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { GrillMinigame, donenessOf } from '../systems/GrillMinigame';
import { recordPlate } from '../systems/JournalSystem';
import { makeAvatar } from '../ui/avatarArt';
import { showAwards } from '../ui/milestonePopup';
import { accuracy, payout, type Order } from '../systems/RatingSystem';
import { PauseMenu } from '../ui/PauseMenu';
import { glassPanel, goTo, money, onKey, text } from '../ui/widgets';
import { BeachShackArt } from '../ui/cooking/shackArt';
import { CookingOverlay, hexCss, mountEmptyNight, type TicketView } from '../ui/dom/cookingOverlay';

interface Guest { name: string; order: Order; fish: CaughtFish; tex: string; status: 'waiting' | 'cooking' | 'leaving'; }
interface SeatView { sprite: Phaser.GameObjects.Image; }
interface Puff { s: Phaser.GameObjects.Image; vx: number; vy: number; life: number; max: number; }

const SEAT_COLORS = [PALETTE.turquoise, PALETTE.tangerine, 0xe86a8a];
const GUEST_NAMES = ['Mina', 'Jun', 'Soo-ah', 'Dae-ho', 'Hana', 'Kai', 'Lena', 'Omar', 'Yuki', 'Marco', 'Bo-ra', 'Tae', 'Priya', 'Sam', 'Ji-woo', 'Rosa',
  'Eun-ji', 'Theo', 'Ana', 'Min-jun', 'Grace', 'Haru', 'Nia', 'Seo-yeon'];
const SLOT_X = [166, 248, 330];
const GRATE_Y = 146;
const GRILL_LEFT = 124;
const GRILL_RIGHT = 372;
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
  private flames: Phaser.GameObjects.Image[] = [];
  private puffs: Puff[] = [];
  private emitAcc = [0, 0, 0];
  private pause: PauseMenu | null = null;
  private streak = 0;
  private ending = false;
  private finished = false;
  private grillReady = false; // false on an empty night (no grill objects are built)
  private coinFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private art!: BeachShackArt;
  private ui: CookingOverlay | null = null;
  private elapsed = 0;
  private lidRattle = 0; // s left on the "open the lid first" rattle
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
    this.flames = [];
    this.puffs = [];
    this.emitAcc = [0, 0, 0];
    this.elapsed = 0;
    this.streak = 0;
    this.ending = false;
    this.finished = false;
    this.grillReady = false;
    this.pause = null;
    this.ui = null;
    this.lastTap = { key: '', at: -1e9 };
    state.served = [];
    state.unserved = 0;
  }

  create(): void {
    this.cameras.main.fadeIn(400, 23, 20, 28);
    audio.setAmbient('night');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => audio.stopLoops());

    if (!state.cooler.length) {
      this.art = new BeachShackArt(this, null);
      mountEmptyNight(this, () => this.finish());
      return;
    }
    this.art = new BeachShackArt(this, { left: GRILL_LEFT, right: GRILL_RIGHT, grateY: GRATE_Y, slotX: SLOT_X });
    // The player's avatar runs the grill from behind the counter, between the first two guests.
    makeAvatar(this, 162, 116, { anim: 'idle' });

    // Every fish in the cooler becomes one guest's order.
    const fish = Phaser.Utils.Array.Shuffle([...state.cooler]);
    const names = Phaser.Utils.Array.Shuffle([...GUEST_NAMES]);
    this.queue = fish.map((f, i) => ({
      name: names[i % names.length],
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

    this.makeSeats();
    this.makeGrill();
    this.makeUi();
    this.coinFx = this.add.particles(0, 0, 'coin', {
      speed: { min: 60, max: 150 }, angle: { min: 220, max: 320 }, gravityY: 360, lifespan: { min: 600, max: 900 },
      rotate: { min: 0, max: 360 }, emitting: false,
    }).setDepth(40);
    this.pause = new PauseMenu(this, () => !this.ending);
    this.grillReady = true;
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) this.time.delayedCall(300 + i * 450, () => this.seatNext(i));
  }

  // ---------- setup ----------
  private makeSeats() {
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      const cx = this.seatCX(i);
      const sprite = this.add.image(cx, 112, 'cust-0').setOrigin(0.5, 1).setScale(2).setVisible(false);
      // The guest's click area. Their DOM ticket sits on top of its upper part and forwards clicks here.
      const zone = this.add.zone(cx, 62, 150, 96).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.clickSeat(i));
      this.seatViews.push({ sprite });
    }
  }

  private seatCX(i: number) { return 84 + i * 156; }

  private makeGrill() {
    for (let i = 0; i < 9; i++) this.flames.push(this.add.image(140 + i * 27, GRATE_Y + 14, 'flame').setOrigin(0.5, 1));
    this.grillG = this.add.graphics();
    for (let i = 0; i < 3; i++) {
      const zone = this.add.zone(SLOT_X[i], GRATE_Y, 78, 52).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.clickSlot(i));
    }
  }

  private makeUi() {
    this.ui = new CookingOverlay(this, {
      pause: () => this.pause?.toggle(),
      closeUp: () => this.finish(),
      toggleLid: () => this.toggleLid(),
      serve: () => { if (this.selected >= 0) this.serve(this.selected); },
      season: (i) => this.applySeasoning(i),
      topping: (i) => this.applyTopping(i),
      ticket: (i) => this.clickSeat(i),
    }, SEASONINGS.map((s) => hexCss(SEASONING_COLORS[s])), TOPPINGS.map((t) => hexCss(TOPPING_COLORS[t])));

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

  // ---------- guests ----------
  private seatNext(i: number) {
    if (this.seats[i] || !this.queue.length) return;
    const guest = this.queue.shift()!;
    this.seats[i] = guest;
    const v = this.seatViews[i];
    v.sprite.setTexture(guest.tex).setVisible(true).setAlpha(0).setY(122);
    this.tweens.add({ targets: v.sprite, alpha: 1, y: 112, duration: 300, ease: 'Back.easeOut' });
  }

  /** The ticket over seat i. With the lid closed it never says how far along the fish is. */
  private ticketView(i: number): TicketView | null {
    const guest = this.seats[i];
    if (!guest) return null;
    const o = guest.order;
    const slotIdx = this.grill.slots.findIndex((s) => s.seat === i && s.fish);
    let status = 'Click to start grilling';
    let st: TicketView['state'] = 'waiting';
    if (slotIdx >= 0) {
      st = 'cooking';
      if (this.grill.lidClosed) status = 'Under the lid · watch the smoke';
      else {
        const d = donenessOf(this.grill.slots[slotIdx].cook);
        if (d === o.doneness) { st = 'ready'; status = `${d} now · double-click to serve`; }
        else status = d === 'Raw' ? 'On the grill · still raw' : `On the grill · ${d}`;
      }
    }
    return {
      guest: guest.name,
      fish: speciesById(o.species).shortName,
      tier: o.tier,
      craving: state.isCraving(o.tier),
      doneness: o.doneness,
      seasonIdx: SEASONINGS.indexOf(o.seasoning),
      toppingIdx: TOPPINGS.indexOf(o.topping),
      seasonColor: hexCss(SEASONING_COLORS[o.seasoning]),
      toppingColor: hexCss(TOPPING_COLORS[o.topping]),
      status,
      state: st,
      selected: slotIdx >= 0 && slotIdx === this.selected,
    };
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
    if (this.pause?.paused || this.finished) return;
    if (!this.grill.slots[i]?.fish) { this.select(i); return; }
    if (this.isDoubleClick(this.tapKey(i))) { this.serve(i); return; }
    this.select(i);
  }

  private clickSeat(i: number) {
    if (this.pause?.paused || this.finished) return;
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
    if (placed < 0) { this.flash('The grill is full. Serve a fish first.', 'warn'); return; }
    this.lastTap = { key: '', at: -1e9 };
    guest.status = 'cooking';
    const img = this.add.image(SLOT_X[placed], GRATE_Y - 2, fishTexture(guest.fish.species)).setScale(guest.fish.tier >= 4 ? 0.9 : 1.2);
    this.fishOnGrill[placed] = img;
    this.grillG.setDepth(0); img.setDepth(1);
    this.select(placed);
  }

  private serve(slotIdx: number) {
    const slot = this.grill.slots[slotIdx];
    if (!slot.fish) return;
    // v0.4: nothing leaves the grill while the lid is closed (single click, double-click, Serve or Enter).
    if (this.grill.lidClosed) {
      this.lidRattle = 0.32;
      audio.lid(false);
      this.flash('Open the lid first', 'warn', 1100);
      return;
    }
    const seat = slot.seat;
    const guest = this.seats[seat]!;
    const done = donenessOf(slot.cook);
    // Guard against accidental serves: a fish must reach at least Light Sear before it can leave the grill.
    if (done === 'Raw') {
      this.flash(this.grill.lidClosed ? 'Still raw under that lid. Keep cooking.' : 'Still raw! Cook it to at least Light Sear.', 'warn');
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
    // Fresh-Packed tip (v0.4): a 100%-filled cooler adds +10% to every plate tonight (a Burnt plate still pays $0).
    const tip = state.tightPack ? TIGHT_PACK_TIP : 0;
    const pay = Math.round(payout(fish.species, acc, craving, done) * (1 + streakBonus + tip));
    state.served.push({ tier: fish.tier, species: fish.species, accuracy: acc, payout: pay, craving, doneness: done, targetDoneness: guest.order.doneness, streak: this.streak });
    this.earnings += pay;
    const awards = recordPlate(pay, perfect);
    this.grill.take(slotIdx);
    this.fishOnGrill[slotIdx]?.destroy();
    this.fishOnGrill[slotIdx] = null;
    if (this.selected === slotIdx) this.selected = -1;

    guest.status = 'leaving';
    this.seats[seat] = null;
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
    const moodColor = burnt ? GLASS.rose : acc >= 0.6 ? GLASS.mint : acc >= 0.35 ? GLASS.amber : GLASS.rose;
    const line2 = burnt ? '\nno pay, rating down' : streakBonus > 0 ? `\nstreak +${Math.round(streakBonus * 100)}%` : '';
    // Mood + payout on a small navy glass card that floats up and fades (the guest's ticket is gone by now).
    const pop = this.add.container(v.sprite.x, 72).setDepth(30);
    const pt = text(this, 0, 0, `${mood} +${money(pay)}${line2}`, { origin: [0.5, 0.5], color: moodColor, align: 1, bold: true });
    const pw = pt.width + 12, ph = pt.height + 5;
    const pbg = this.add.graphics();
    glassPanel(pbg, -pw / 2, -ph / 2, pw, ph, { tone: 'night', radius: Math.min(ph / 2, 6) });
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
      onComplete: () => { v.sprite.setVisible(false).setX(this.seatCX(seat)); this.time.delayedCall(500, () => this.seatNext(seat)); },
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
    if (!this.grillReady || this.finished || this.pause?.paused) return;
    this.grill.lidClosed = !this.grill.lidClosed;
    audio.lid(!this.grill.lidClosed);
  }

  private select(i: number) {
    this.selected = this.grill.slots[i]?.fish ? i : -1;
  }

  private applySeasoning(i: number) {
    if (this.selected < 0) { this.flash('Select a fish on the grill first.', 'info'); return; }
    this.grill.slots[this.selected].seasoning = SEASONINGS[i];
  }

  private applyTopping(i: number) {
    if (this.selected < 0) { this.flash('Select a fish on the grill first.', 'info'); return; }
    this.grill.slots[this.selected].topping = TOPPINGS[i];
  }

  private flash(msg: string, tone: 'warn' | 'info' | 'good', ms?: number) {
    this.ui?.flash(msg, tone, ms);
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.ending = true;
    this.ui?.setCloseEnabled(false);
    audio.stopLoops();
    state.unserved = this.queue.length + this.seats.filter((s) => s).length;
    goTo(this, 'NightSummary');
  }

  // ---------- loop ----------
  update(_t: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 0.05);
    if (this.lidRattle > 0) this.lidRattle = Math.max(0, this.lidRattle - dt);
    const frozen = !!this.pause?.paused;
    const heat = (this.grill.temp - GRILL.tempMin) / (GRILL.tempMax - GRILL.tempMin);
    this.art.update(frozen ? 0 : dt, this.grillReady ? heat : 0, this.grill.lidClosed);
    if (!this.grillReady || frozen) return;
    this.elapsed += dt;
    this.grill.update(dt);
    const onGrill = this.grill.slots.filter((sl) => sl.fish).length;
    const heat01 = (this.grill.temp - GRILL.tempMin) / (GRILL.tempMax - GRILL.tempMin);
    audio.setSizzle(this.ending ? 0 : (0.15 + heat01 * 0.85) * (onGrill ? 0.4 + onGrill * 0.2 : 0.25), this.grill.lidClosed);
    this.drawGrill();
    this.updateSmoke(dt);

    this.flames.forEach((f, i) => {
      f.setScale(1, 0.6 + heat01 * 1.2 + 0.25 * Math.sin(this.elapsed * 12 + i * 2)).setAlpha(0.5 + heat01 * 0.5);
      f.setVisible(!this.grill.lidClosed);
    });

    const ui = this.ui!;
    const sel = this.selected >= 0 ? this.grill.slots[this.selected] : null;
    ui.setGauge(this.grill.tempC, heat01, this.grill.lidClosed);
    ui.setTray(sel ? SEASONINGS.indexOf(sel.seasoning) : -1, sel ? TOPPINGS.indexOf(sel.topping) : -1, !!sel);
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) ui.setTicket(i, this.ticketView(i));

    const servedCount = state.served.length;
    ui.setTop({
      night: state.day, rating: state.rating, earned: money(this.earnings), fishLeft: this.total - servedCount,
      streak: this.streak, streakPct: Math.round(Math.max(0, this.streak - 1) * STREAK_BONUS_PER_PLATE * 100),
    });
    const allDone = servedCount === this.total;
    ui.setCloseLabel(allDone ? 'End the night' : 'Close up');
    // Every fish in the cooler has been cooked and served: wrap up the night automatically.
    if (allDone && !this.ending) {
      this.ending = true;
      this.flash('Everyone is fed. Closing up the grill...', 'good', 0);
      this.time.delayedCall(AUTO_END_NIGHT_DELAY * 1000, () => this.finish());
    }
  }

  private drawGrill() {
    const g = this.grillG;
    g.clear();
    const left = GRILL_LEFT, right = GRILL_RIGHT;
    // Kettle body (basalt black). It starts below the coal bed so the charcoal glows through the gap.
    g.fillStyle(0x0c080c).fillRect(left + 6, GRATE_Y + 12, 4, 7).fillRect(right - 10, GRATE_Y + 12, 4, 7);
    g.fillStyle(0x1a161e).fillRect(left + 10, GRATE_Y + 18, right - left - 20, 36);
    g.fillStyle(0x3a3440).fillRect(left + 10, GRATE_Y + 18, right - left - 20, 2);
    g.fillStyle(0x100c12).fillRect(left + 10, GRATE_Y + 52, right - left - 20, 2);
    g.fillStyle(0x1a161e).fillRect(left + 20, GRATE_Y + 54, 4, 6).fillRect(right - 24, GRATE_Y + 54, 4, 6);
    // Air vents under each grate glow with the coals.
    const vent = this.art.ventColor();
    for (const cx of SLOT_X) for (let k = -1; k <= 1; k++) {
      g.fillStyle(0x08060a).fillRect(cx + k * 10 - 3, GRATE_Y + 31, 6, 4);
      g.fillStyle(vent, 0.9).fillRect(cx + k * 10 - 2, GRATE_Y + 32, 4, 2);
    }
    // Grate
    g.fillStyle(0x4a4352).fillRect(left, GRATE_Y + 8, right - left, 4);
    for (let x = left; x < right; x += 6) g.fillStyle(0x6a6372).fillRect(x, GRATE_Y + 8, 2, 4);

    for (let i = 0; i < 3; i++) {
      const s = this.grill.slots[i];
      const img = this.fishOnGrill[i];
      const cx = SLOT_X[i];
      if (img && s.fish) {
        const d = donenessOf(s.cook);
        img.setTint(DONENESS_TINT[d]).setVisible(!this.grill.lidClosed);
        img.y = GRATE_Y + 3 + (s.cook > 5 ? Math.round(Math.sin(this.elapsed * 20 + i) * 0.6) : 0);
        g.fillStyle(SEAT_COLORS[s.seat]).fillRect(cx - 36, GRATE_Y - 18, 3, 6);
        if (!this.grill.lidClosed) {
          // Exact cook bar, segmented by doneness thresholds (hidden entirely under the lid).
          const bw = 64, bx = cx - bw / 2, by = GRATE_Y + 22;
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
        }
        if (this.selected === i) {
          g.lineStyle(1, GLASS.tealHi, 1);
          g.strokeRoundedRect(cx - 38.5, GRATE_Y - 20.5, 77, 34, 5);
          g.fillStyle(GLASS.tealHi, 0.12).fillRoundedRect(cx - 38.5, GRATE_Y - 20.5, 77, 34, 5);
        }
      }
    }

    if (this.grill.lidClosed) {
      // Domed lid: hides fish and bars entirely. It rattles when you try to serve under it.
      const rx = this.lidRattle > 0 ? Math.round(Math.sin(this.lidRattle * 70) * 1.5) : 0;
      const top = GRATE_Y - 28 - (this.lidRattle > 0 && Math.sin(this.lidRattle * 55) > 0.4 ? 1 : 0);
      const left = GRILL_LEFT + rx, right = GRILL_RIGHT + rx;
      g.fillStyle(0x141018).fillRect(left - 1, top - 1, right - left + 2, 40);
      g.fillStyle(PALETTE.tangerineDark).fillRect(left, top + 4, right - left, 34);
      g.fillStyle(PALETTE.tangerineDark).fillRect(left + 6, top, right - left - 12, 4);
      g.fillStyle(PALETTE.tangerine).fillRect(left + 6, top, right - left - 12, 2);
      g.fillStyle(0xffc070).fillRect(left + 10, top + 6, right - left - 20, 1);
      for (const cx0 of SLOT_X) { const cx = cx0 + rx; g.fillStyle(0x141018).fillRect(cx - 6, top + 10, 12, 2).fillRect(cx - 6, top + 14, 12, 2); }
      g.fillStyle(0x141018).fillRect(232 + rx, top - 5, 32, 4);
      g.fillStyle(0x8a5a34).fillRect(234 + rx, top - 4, 28, 2);
    } else {
      // Lid propped open at the back.
      g.fillStyle(0x141018).fillRect(left - 1, GRATE_Y - 30, right - left + 2, 5);
      g.fillStyle(PALETTE.tangerineDark).fillRect(left, GRATE_Y - 29, right - left, 3);
    }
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
