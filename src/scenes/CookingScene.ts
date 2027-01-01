// Night cycle, Location 1: Beach Grill. One to three grill slots by grill tier
// (state.grillLevel), up to three seated guests at every tier, no patience timers.
// The moonlit charcoal shack is pixel art on the canvas (src/ui/cooking/shackArt.ts), each tier's
// grill and slot positions come from src/ui/cooking/grillTierArt.ts; guests,
// fish, cook bars and plate FX stay in Phaser. The HUD, order tickets, temperature gauge, lid toggle
// and seasoning/topping trays are HTML "Moonlit Ember Glass" (src/ui/dom/cookingOverlay.ts).
import Phaser from 'phaser';
import {
  AUTO_END_NIGHT_DELAY, DONENESS, DOUBLE_CLICK_MS, FAN, FLIP, PREP, SERVE_FLY_MS, DONENESS_THRESHOLDS, GRILL,
  JUICE_TIP, MAX_SEATED_CUSTOMERS, PERFECT_ACCURACY, REEF_GARNISH_TIP, SEASONINGS, SEASONING_COLORS, STREAK_BONUS_PER_PLATE, TOPPINGS, TOPPING_COLORS, type Doneness,
} from '../config/cookingData';
import { fishTexture, isLegendary, speciesById, type FishTier } from '../config/fishData';
import { fruitById } from '../config/fruitStandData';
import { GLASS, PALETTE } from '../config/gameConfig';
import { state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { GrillMinigame, donenessOf, type FlipGrade } from '../systems/GrillMinigame';
import { festivalOn } from '../systems/Festivals';
import { fishWanted, planGrillGuests, turnToFish, type GrillGuest } from '../systems/GrillLine';
import type { RegularId } from '../config/regularsData';
import { trendingPay } from '../systems/Gazette';
import { recordPlate } from '../systems/JournalSystem';
import { plateDish, tableOrders, unfed } from '../systems/Platters';
import { cookedFish } from '../ui/art';
import { makeAvatar } from '../ui/avatarArt';
import { FESTIVAL_HINT, festivalNight, platterView, type FestivalNight } from '../ui/festival/festivalNight';
import { showAwards } from '../ui/milestonePopup';
import { accuracy, platePay, receiptPieces } from '../systems/RatingSystem';
import { countPlate, seatRegular, wallOf } from '../systems/Regulars';
import { litSeat, slotForSeat, ticketLight } from '../systems/TicketLink';
import { fogTip } from '../systems/Weather';
import { catTip } from '../systems/CatCare';
import { countToward } from '../systems/Trophies';
import { PauseMenu } from '../ui/PauseMenu';
import { asHud } from '../ui/hud';
import { glassPanel, goTo, money, text } from '../ui/widgets';
import { device, isHeld, onAction, padStick, rumble, setSteps, type ActionEvent } from '../ui/actions';
import { promptWord } from '../ui/dom/prompts';
import { BeachShackArt, drawCuttingBoard, drawKnife, makeBambooFan, makeSauceBottle, makeShaker } from '../ui/cooking/shackArt';
import { GRATE_Y, GRILL_LAYOUTS, makeGrillTierArt, type GrillLayout, type GrillTierArt } from '../ui/cooking/grillTierArt';
import { GuestSpotlight } from '../ui/cooking/guestSpotlight';
import { jugFull, jugLevel, JuicerStand, newJug, STAND_AT, type Jug } from '../ui/cooking/juicerStand';
import { GuestList } from '../ui/people/guests';
import { guestTexture, RegularNight, WallView } from '../ui/regulars/regularNight';
import { ensureJuiceIcon } from '../ui/hallabong/glassArt';
import { critterImage, netKey } from '../ui/reef/critterArt';
import { attachBackdrop, backdropModule, captureArt, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { GrillBackdrop3D, GrillSetState } from '../render3d/GrillBackdrop3D';
import { NightCat, pawTexture } from '../ui/cat/nightCat';
import { CookingOverlay, hexCss, mountEmptyNight, type TicketView } from '../ui/dom/cookingOverlay';
import { JuicerOverlay } from '../ui/dom/juicerOverlay';
import { laneNote, type Tone } from '../ui/dom/toastLane';

const GRILL_3D = backdropModule<GrillSetState>(() => import('../render3d/GrillBackdrop3D').then((m) => m.GrillBackdrop3D));

interface Guest extends GrillGuest { tex: number; regular?: RegularId; }
interface SeatView { sprite: Phaser.GameObjects.Image; }
interface Puff { s: Phaser.GameObjects.Image; vx: number; vy: number; life: number; max: number; }
/** v0.5 what's been done to a fillet, drawn over it (fish-local px, origin at the fish centre). */
interface Dressing {
  specks: { x: number; y: number; c: number }[];
  drizzle: { x: number; y: number }[][]; // strokes
  drizzleColor: number;
  drizzleAnim: { path: { x: number; y: number }[]; t: number } | null; // auto zigzag being drawn
  flipT: number; // s left on the flip arc (0 = resting)
}
const emptyDressing = (): Dressing => ({ specks: [], drizzle: [], drizzleColor: 0, drizzleAnim: null, flipT: 0 });
/** Trophy prep on the cutting board (Tier 4-5). */
interface Prep {
  guestSeat: number;
  root: Phaser.GameObjects.Container;
  fish: Phaser.GameObjects.Image;
  lines: { x: number; y0: number; y1: number; cut: boolean; g: Phaser.GameObjects.Graphics }[];
  count: Phaser.GameObjects.Text;
  hint: Phaser.GameObjects.Text;
  /** The knife the stick and the arrow keys move. It stays away while a mouse does the cutting. */
  knife: { x: number; y: number; shown: boolean; g: Phaser.GameObjects.Graphics };
  last: { x: number; y: number } | null;
  done: boolean;
}

const SEAT_COLORS = [PALETTE.turquoise, PALETTE.tangerine, 0xe86a8a];
/** How far the knife goes: the cutting board, in world px. */
const KNIFE_AREA = { x0: 148, x1: 348, y0: 78, y1: 158 };
const GUEST_FEET_Y = 112;
/** The ledge between the kitchen and the guests, where the cats sit. */
const LEDGE_Y = 114.5;
const NOT_COOKING = 'Put their fish on the grill first.';
const DONENESS_BAR_COLORS: Record<Doneness, number> = {
  Raw: 0xe89aa0, 'Light Sear': 0xf0c070, Medium: 0xc8803a, 'Well-Blackened': 0x6a3a20, Burnt: 0x201818,
};

/** Small fish are painted bigger on the grate, so their sear reads at a glance. */
const grillSize = (f: { tier: FishTier; species: string }) => (f.tier === 1 ? 1.5 : isLegendary(f.species) ? 1 : 1.25);

const shadeColor = (c: number, t: number) => {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(t >= 0 ? v + (255 - v) * t : v * (1 + t))));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};

export class CookingScene extends Phaser.Scene {
  private grill!: GrillMinigame;
  private layout!: GrillLayout; // slot and prop positions for the owned grill
  private grillArt!: GrillTierArt;
  private queue: Guest[] = [];
  private faces = new GuestList();
  private seats: (Guest | null)[] = [];
  private seatViews: SeatView[] = [];
  private spotlight!: GuestSpotlight;
  private selected = -1;
  /** The picked guest's seat, or -1. Their fish may still be waiting: then no slot is selected. */
  private pick = -1;
  private earnings = 0;
  /** Plates to serve tonight. */
  private total = 0;
  private festival: FestivalNight | null = null;
  private icons = new Map<string, string>();
  private grillG!: Phaser.GameObjects.Graphics;
  private fishOnGrill: (Phaser.GameObjects.Image | null)[] = [];
  private flames: Phaser.GameObjects.Image[] = [];
  private puffs: Puff[] = [];
  private emitAcc: number[] = [];
  private pause: PauseMenu | null = null;
  private streak = 0;
  /** v0.6: Luxury Reef Garnish toggle. Off at the start of every night. */
  private garnishOn = false;
  /** v0.8 Fruit Squeezing Stand: tonight's jug, null without the stand. */
  private jug: Jug | null = null;
  private stand: JuicerStand | null = null;
  private juicer: JuicerOverlay | null = null;
  private wall!: WallView;
  private regulars: RegularNight | null = null;
  /** Where the last plate landed. */
  private tipX = 0;
  private ending = false;
  private finished = false;
  private cat!: NightCat;
  private grillReady = false; // false on an empty night (no grill objects are built)
  private coinFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private art!: BeachShackArt;
  /** 2D scenery and grill art, hidden while the 3D set is up. */
  private flatArt: Phaser.GameObjects.GameObject[] = [];
  private in3d = false;
  private set3d: BackdropHandle<GrillSetState, GrillBackdrop3D> | null = null;
  private ui: CookingOverlay | null = null;
  private elapsed = 0;
  private lidRattle = 0; // s left on the "open the lid first" rattle
  // Double-click tracking: what was last clicked, when, and whether its fish was already cooking then.
  private lastTap: { key: string; at: number } = { key: '', at: -1e9 };
  // v0.5 hands-on grill
  private marksG!: Phaser.GameObjects.Graphics; // grill marks, spice and sauce on the fillets
  private ringG!: Phaser.GameObjects.Graphics; // flip rings
  private dressing: Dressing[] = [];
  private paint: { slot: number; stroke: { x: number; y: number }[] } | null = null; // drag-to-drizzle
  private fan!: Phaser.GameObjects.Container;
  private fanBusyFor = 0; // ms until the fan's swing is over
  private emberFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private prep: Prep | null = null;
  private prepFrame = -1; // frame the board opened on (the click that opened it never cuts)

  constructor() { super('Cooking'); }

  init(): void {
    const slots = state.grill.slots;
    this.grill = new GrillMinigame(slots);
    this.layout = GRILL_LAYOUTS[state.grillLevel];
    this.queue = [];
    this.seats = Array(MAX_SEATED_CUSTOMERS).fill(null);
    this.seatViews = [];
    this.selected = -1;
    this.pick = -1;
    this.earnings = 0;
    this.fishOnGrill = Array(slots).fill(null);
    this.flames = [];
    this.puffs = [];
    this.emitAcc = Array(slots).fill(0);
    this.elapsed = 0;
    this.streak = 0;
    this.garnishOn = false;
    this.jug = state.hasJuicer ? newJug(fruitById(state.selectedFruitId).id) : null;
    this.stand = null;
    this.juicer = null;
    this.regulars = null;
    this.ending = false;
    this.finished = false;
    this.grillReady = false;
    this.pause = null;
    this.ui = null;
    this.flatArt = [];
    this.festival = null;
    this.icons.clear();
    this.set3d = null;
    this.in3d = false;
    this.lastTap = { key: '', at: -1e9 };
    this.dressing = Array.from({ length: slots }, emptyDressing);
    this.paint = null;
    this.fanBusyFor = 0;
    this.prep = null;
    state.resetNightLedger();
    state.served = [];
    state.unserved = 0;
  }

  create(): void {
    this.cameras.main.fadeIn(400, 23, 20, 28);
    audio.setAmbient('night');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => audio.stopLoops());
    setSteps(this, () => (this.finished ? null : !this.grillReady ? 'night.closed' : this.prep ? 'grill.fillet' : this.juicer?.open ? 'grill.juicer' : 'grill.cook'));

    const decorate = () => { this.festival = festivalNight(this, 'grill', state.day, (build) => this.scenery(build)); };
    if (!state.cooler.length) {
      this.art = this.scenery(() => new BeachShackArt(this, null, !!this.jug));
      decorate();
      this.makeStand();
      this.wall = this.scenery(() => new WallView(this, 'grill'));
      this.makeCat();
      this.attach3d();
      mountEmptyNight(this, () => this.finish());
      return;
    }
    this.art = this.scenery(() => new BeachShackArt(this, { left: this.layout.left, right: this.layout.right, grateY: GRATE_Y, slotX: this.layout.slotX }, !!this.jug));
    decorate();
    this.makeStand();
    this.wall = this.scenery(() => new WallView(this, 'grill'));
    // The player's avatar runs the grill from behind the counter, between the first two guests.
    makeAvatar(this, 162, 116, { anim: 'idle' });

    this.queue = planGrillGuests(state.cooler, !!festivalOn(state.day)).map((g) => ({ ...g, tex: this.faces.next() }));
    seatRegular(state, this.queue, (g) => tableOrders(g).map((o) => o.species));
    this.total = state.cooler.length;

    this.makeSeats();
    this.makeCat();
    this.makeGrill();
    this.makeUi();
    this.coinFx = this.add.particles(0, 0, 'coin', {
      speed: { min: 60, max: 150 }, angle: { min: 220, max: 320 }, gravityY: 360, lifespan: { min: 600, max: 900 },
      rotate: { min: 0, max: 360 }, emitting: false,
    }).setDepth(40);
    this.pause = new PauseMenu(this, () => !this.ending);
    this.grillReady = true;
    this.attach3d();
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) this.time.delayedCall(300 + i * 450, () => this.seatNext(i));
    if (this.queue.some((g) => g.platter)) this.flash(FESTIVAL_HINT, 'info', 4500);
  }

  // ---------- 3D set ----------
  /** Build 2D art that the 3D set replaces. */
  private scenery<T>(build: () => T): T {
    const { result, objects } = captureArt(this, build);
    this.flatArt.push(...objects);
    return result;
  }

  private attach3d() {
    const canvas = (key: string) => this.textures.get(key).getSourceImage() as HTMLCanvasElement;
    this.set3d = attachBackdrop<GrillSetState, GrillBackdrop3D>(this, {
      module: GRILL_3D,
      state: () => ({
        level: state.grillLevel, lit: this.grillReady, lidClosed: this.grill.lidClosed, cat: this.cat.stage, surfboard: state.lastSurfboard,
        juicer: this.jug && { fruit: this.jug.fruit, level: jugLevel(this.jug) }, neon: canvas('shack-neon-v1'), festival: this.festival?.dress ?? null, wall: wallOf(state),
      }),
      on3d: (on) => {
        this.in3d = on;
        this.cat.set3d(on);
        // The shack also adds charcoal wisps as it runs; take the ones in flight along.
        const wisps = this.children.list.filter((o) => (o as Phaser.GameObjects.Image).texture?.key === 'smoke' && (o as Phaser.GameObjects.Image).depth === 3);
        showArt(this, [...this.flatArt, ...wisps], !on);
        if (!on) this.art.update(0, this.grillReady ? this.heat01() : 0, this.grill.lidClosed);
        // Redraw now: the switch can come while the game is paused.
        if (this.grillReady) this.drawGrill();
      },
    });
  }

  private heat01() { return (this.grill.temp - GRILL.tempMin) / (GRILL.tempMax - GRILL.tempMin); }

  // ---------- setup ----------
  /** The stand is scenery like the rest of the deck; what you click is the zone from makeUi. */
  private makeStand() {
    const jug = this.jug;
    if (jug) this.stand = this.scenery(() => new JuicerStand(this, jug));
  }

  private makeSeats() {
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      const cx = this.seatCX(i);
      const sprite = this.add.image(cx, GUEST_FEET_Y, '__DEFAULT').setOrigin(0.5, 1).setVisible(false);
      // The guest's click area. Their DOM ticket sits on top of its upper part and forwards clicks here.
      const zone = this.add.zone(cx, 62, 150, 96).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.clickSeat(i));
      this.seatViews.push({ sprite });
    }
    this.spotlight = new GuestSpotlight(this, GUEST_FEET_Y);
  }

  /** For the smoke run, and the console. */
  get catPlay() { return this.cat.play; }

  /** The cats sit behind the grill and the plates that fly over it. */
  private makeCat() {
    this.cat = new NightCat(this, {
      floor: LEDGE_Y, depth: 0, queen: true,
      food: () => (this.grill.lidClosed ? [] : this.fishOnGrill.filter((f) => !!f).map((f) => f.getBounds())).map((b) => ({ x: b.x, y: b.y, w: b.width, h: b.height })),
      live: () => this.grillReady && !this.finished && !this.pause?.paused && !this.prep && !this.juicer?.open && !this.regulars?.reading,
    });
  }

  private seatCX(i: number) { return 84 + i * 156; }

  private makeGrill() {
    for (const x of this.layout.flameX) this.flames.push(this.scenery(() => this.add.image(x, GRATE_Y + 14, 'flame').setOrigin(0.5, 1)));
    this.grillArt = this.scenery(() => makeGrillTierArt(this, state.grillLevel));
    this.grillG = this.add.graphics();
    this.marksG = this.add.graphics().setDepth(2);
    this.ringG = asHud(this.add.graphics().setDepth(7));
    for (let i = 0; i < this.grill.slots.length; i++) {
      const zone = this.add.zone(this.layout.slotX[i], GRATE_Y, 78, 52).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
        if (!ptr.leftButtonDown()) return;
        this.clickSlot(i);
        // Pressing on a sauced fillet starts a drag-to-drizzle stroke.
        const sl = this.grill.slots[i];
        if (sl.fish && sl.topping !== 'None' && !this.grill.lidClosed) this.paint = { slot: i, stroke: [] };
      });
    }
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (ptr: Phaser.Input.Pointer) => this.onPointerMove(ptr));
    const up = () => { this.paint = null; if (this.prep) this.prep.last = null; };
    this.input.on(Phaser.Input.Events.POINTER_UP, up);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, up);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (ptr: Phaser.Input.Pointer) => this.prepPointer(ptr, true));

    // Bamboo coal fan, leaning by the right side of the grill.
    const { x: fanX, y: fanY } = this.layout.fan;
    this.fan = makeBambooFan(this, fanX, fanY).setDepth(8).setAngle(-12);
    const fz = this.add.zone(fanX, fanY - 16, 26, 34).setInteractive({ useHandCursor: true });
    fz.on('pointerdown', () => this.fanCoals());
    this.emberFx = this.add.particles(0, 0, 'px', {
      speed: { min: 50, max: 150 }, angle: { min: 245, max: 295 }, gravityY: -20, lifespan: { min: 600, max: 1100 },
      scale: { start: 1.5, end: 0.5 }, alpha: { start: 1, end: 0 }, tint: [0xffd27a, 0xff8a30, 0xff5a20], blendMode: 'ADD', emitting: false,
    }).setDepth(9);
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
      dish: (seat, i) => this.clickDish(seat, i),
      garnish: () => this.toggleGarnish(),
      juicer: () => this.openJuicer(),
    }, SEASONINGS.map((s) => hexCss(SEASONING_COLORS[s])), TOPPINGS.map((t) => hexCss(TOPPING_COLORS[t])),
      this.reefLeft() > 0 ? { abalone: critterImage(this, 'abalone').src, uni: critterImage(this, 'uni').src } : null, !!this.jug);
    this.cat.mountButtons(this.ui.catHost);
    if (this.jug) {
      const { x, y, w, h } = STAND_AT;
      const zone = this.add.zone(x + w / 2 + 1, y + h / 2, w - 4, h).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.openJuicer());
      this.showJug();
    }

    this.regulars = new RegularNight(this, 'grill', this.wall, {
      free: () => this.grillReady && !this.ending && !this.pause?.paused && !this.prep && !this.juicer?.open,
      opened: () => { this.paint = null; this.ui?.setPrepping(true); },
      closed: () => this.ui?.setPrepping(false),
      hung: () => this.set3d?.sync(),
      popTip: (tip, key) => this.popTip(this.tipX, tip, key, 106),
    });

    onAction(this, (e) => this.act(e));
  }

  private act(e: ActionEvent) {
    if (this.juicer?.open) { this.juicer.act(e); return; }
    if (!e.down) return;
    if (e.id === 'pause') { this.pause?.toggle(); return; }
    if (this.prep) return; // the knife reads what is held in moveKnife()
    switch (e.id) {
      case 'guestPrev': this.walk(-1); break;
      case 'guestNext': this.walk(1); break;
      case 'slot': if (e.index < this.grill.slots.length) this.select(e.index); break;
      case 'start': this.startPicked(); break;
      case 'season': this.applySeasoning(this.next(SEASONINGS, 'seasoning')); break;
      case 'topping': this.applyTopping(this.next(TOPPINGS, 'topping')); break;
      case 'lid': this.toggleLid(); break;
      case 'flip': this.flipKey(); break;
      case 'fan': this.fanCoals(); break;
      case 'serve': if (this.selected >= 0) this.serve(this.selected); else if (this.pickedGuest()) this.flash(NOT_COOKING, 'info'); break;
      case 'garnish': this.toggleGarnish(); break;
      case 'juicer': this.openJuicer(); break;
      case 'closeUp': this.finish(); break;
    }
  }

  // ---------- picking a guest without the mouse ----------
  private pickedGuest(): Guest | null { return this.seats[this.pick] ?? null; }

  /** One stop for each fish still wanted, in seat order, so a platter takes one step per dish. */
  private stops(): { seat: number; id: number }[] {
    return this.seats.flatMap((g, seat) => (g ? fishWanted(g).map((f) => ({ seat, id: f.id })) : []));
  }

  private walk(dir: 1 | -1) {
    const all = this.stops(), at = all.findIndex((s) => s.seat === this.pick && s.id === this.pickedGuest()?.fish.id);
    if (!all.length) return;
    const to = all[at < 0 ? (dir > 0 ? 0 : all.length - 1) : (at + dir + all.length) % all.length];
    if (at < 0 || all.length > 1) audio.click();
    this.pickDish(to.seat, to.id);
  }

  private pickDish(seat: number, id: number) {
    turnToFish(this.seats[seat]!, id);
    this.pick = seat;
    this.selected = slotForSeat(this.grill.slots, seat, id);
  }

  private startPicked() {
    if (!this.pickedGuest()) this.walk(1);
    const guest = this.pickedGuest();
    // A fish that is already cooking stays put: only the serve button may take it off.
    if (guest && slotForSeat(this.grill.slots, this.pick, guest.fish.id) < 0) this.clickSeat(this.pick);
  }

  /** With a pad in hand somebody is always picked. When a guest leaves, the next one along is. */
  private keepPick() {
    if (device.now !== 'pad') return;
    if (!this.pickedGuest()) {
      const from = Math.max(0, this.pick), n = this.seats.length;
      const seat = Array.from({ length: n }, (_, k) => (from + k) % n).find((i) => this.seats[i]);
      if (seat === undefined) { this.selected = -1; return; }
      this.pick = seat;
    }
    this.selected = slotForSeat(this.grill.slots, this.pick, this.pickedGuest()!.fish.id);
  }

  /** The one after what is on the picked fish now, around and around. */
  private next(all: readonly string[], what: 'seasoning' | 'topping'): number {
    return (all.indexOf(this.grill.slots[this.selected]?.[what] ?? '') + 1) % all.length;
  }

  // ---------- guests ----------
  private seatNext(i: number) {
    if (this.seats[i] || !this.queue.length) return;
    const guest = this.queue.shift()!;
    this.seats[i] = guest;
    const v = this.seatViews[i];
    this.regulars?.arrived(i, guest.regular);
    v.sprite.setTexture(guestTexture(this, guest.regular, guest.tex)).setVisible(true).setAlpha(0).setY(GUEST_FEET_Y + 10);
    this.tweens.add({ targets: v.sprite, alpha: 1, y: GUEST_FEET_Y, duration: 300, ease: 'Back.easeOut' });
  }

  /** The ticket over seat i. With the lid closed it never says how far along the fish is. */
  private ticketView(i: number, lit: number | null): TicketView | null {
    const guest = this.seats[i];
    if (!guest) return null;
    const o = guest.order, picked = lit === i;
    const slotIdx = slotForSeat(this.grill.slots, i, guest.fish.id);
    let status = '';
    let st: TicketView['state'] = 'waiting';
    if (slotIdx >= 0) {
      st = 'cooking';
      if (this.grill.lidClosed) status = 'Under the lid · watch the smoke';
      else {
        const d = donenessOf(this.grill.slots[slotIdx].cook);
        if (d === o.doneness) st = 'ready';
        else status = d === 'Raw' ? 'On the grill · still raw' : `On the grill · ${d}`;
      }
    }
    return {
      guest: guest.name,
      fish: speciesById(o.species).shortName,
      tier: o.tier,
      craving: state.craves(o),
      doneness: o.doneness,
      seasonIdx: SEASONINGS.indexOf(o.seasoning),
      toppingIdx: TOPPINGS.indexOf(o.topping),
      seasonColor: hexCss(SEASONING_COLORS[o.seasoning]),
      toppingColor: hexCss(TOPPING_COLORS[o.topping]),
      status,
      picked,
      state: st,
      light: ticketLight(i, lit),
      platter: platterView(guest.platter, (d) => ({
        name: speciesById(d.fish.species).shortName, icon: this.icon(fishTexture(d.fish.species)), started: slotForSeat(this.grill.slots, i, d.fish.id) >= 0,
      })),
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
    if (this.pause?.paused || this.finished || this.prep) return;
    if (!this.grill.slots[i]?.fish) { this.select(i); return; }
    // v0.5: while a flip ring is showing, a click on the fillet flips it.
    if (this.grill.flipRing(i) !== null) { this.select(i); this.doFlip(i); this.lastTap = { key: '', at: -1e9 }; return; }
    if (this.isDoubleClick(this.tapKey(i))) { this.serve(i); return; }
    this.select(i);
  }

  private clickSeat(i: number) {
    if (this.pause?.paused || this.finished || this.prep) return;
    const guest = this.seats[i];
    if (!guest) return;
    const slot = slotForSeat(this.grill.slots, i, guest.fish.id);
    if (slot >= 0) {
      // Single click on a guest whose fish is cooking just selects it (safe); a double-click serves.
      if (this.isDoubleClick(this.tapKey(slot))) this.serve(slot);
      else this.select(slot);
      return;
    }
    if (!this.grill.slots.some((sl) => !sl.fish)) { this.flash('The grill is full. Serve a fish first.', 'warn'); return; }
    this.lastTap = { key: '', at: -1e9 };
    // v0.5: Tier 4-5 trophies get filleted on the cutting board first.
    if (guest.fish.tier >= PREP.minTier) { this.openPrep(i); return; }
    this.putOnGrill(i);
  }

  /** A dish on a platter's ticket: put it on the grill, or select it there. */
  private clickDish(seat: number, i: number) {
    const guest = this.seats[seat], dish = guest?.platter?.dishes[i];
    if (this.pause?.paused || this.finished || this.prep || !guest || !dish) return;
    turnToFish(guest, dish.fish.id);
    this.clickSeat(seat);
  }

  private icon(key: string): string {
    let src = this.icons.get(key);
    if (!src) this.icons.set(key, src = this.textures.getBase64(key));
    return src;
  }

  /** Lay a guest's fish on the first free grate. */
  private putOnGrill(i: number) {
    const guest = this.seats[i];
    if (!guest) return;
    const placed = this.grill.place(guest.fish, i);
    if (placed < 0) { this.flash('The grill is full. Serve a fish first.', 'warn'); return; }
    this.dressing[placed] = emptyDressing();
    const img = this.add.image(this.layout.slotX[placed], GRATE_Y - 2, cookedFish(this, guest.fish.species, 'Raw', grillSize(guest.fish)));
    this.fishOnGrill[placed] = img;
    this.grillG.setDepth(0); img.setDepth(1);
    this.select(placed);
  }

  private serve(slotIdx: number) {
    const slot = this.grill.slots[slotIdx];
    if (!slot.fish || this.prep) return;
    // v0.4: nothing leaves the grill while the lid is closed (single click, double-click, Serve or Enter).
    if (this.grill.lidClosed) {
      this.lidRattle = 0.32;
      audio.lid(false);
      this.flash('Open the lid first', 'warn', 1100);
      return;
    }
    const seat = slot.seat;
    const guest = this.seats[seat]!;
    turnToFish(guest, slot.fish.id);
    const { order } = guest; // plateDish() moves a platter on to its next one
    const done = donenessOf(slot.cook);
    // Guard against accidental serves: a fish must reach at least Light Sear before it can leave the grill.
    if (done === 'Raw') {
      this.flash(this.grill.lidClosed ? 'Still raw under that lid. Keep cooking.' : 'Still raw! Cook it to at least Light Sear.', 'warn');
      return;
    }
    const fish = slot.fish;
    const burnt = done === 'Burnt';
    const acc = accuracy({ tier: fish.tier, species: fish.species, doneness: done, seasoning: slot.seasoning, topping: slot.topping }, order);
    const craving = state.craves(fish);
    // Perfect-plate streak: plate 2 of a streak earns +10%, plate 3 +20%, and so on. Any miss resets it.
    const perfect = acc >= PERFECT_ACCURACY;
    this.streak = perfect ? this.streak + 1 : 0;
    const { base, pay, streakBonus, flipTip } = platePay({
      species: fish.species, acc, craving, doneness: done, streak: this.streak, tightPack: state.tightPack, crispy: slot.flip === 'crispy',
    });
    // Fresh juice (v0.8): once the jug is full, a glass goes out with every paid plate. Flat tip on top, never multiplied.
    const juice = !burnt && this.jug && jugFull(this.jug) ? Phaser.Math.Between(JUICE_TIP.min, JUICE_TIP.max) : 0;
    // Luxury Reef Garnish (v0.6): one abalone (then uni) per paid plate while the toggle is on. Its own line, never multiplied.
    const reef: 'abalone' | 'uni' | null = !this.garnishOn || burnt ? null : state.reefLuxuryToppings.abalone > 0 ? 'abalone' : state.reefLuxuryToppings.uni > 0 ? 'uni' : null;
    const garnish = reef ? Math.round(base * REEF_GARNISH_TIP) : 0;
    // A sea fog catch sells for more: its own flat line, never multiplied.
    const fog = fish.bonus === 'fog' ? fogTip(speciesById(fish.species).price, pay) : 0;
    const cat = catTip(state, pay, state.served.length);
    const list = speciesById(fish.species).price;
    const trending = trendingPay(state, pay, [{ species: fish.species, list }], acc);
    const { bonus: platter, more } = plateDish(guest, acc, 1), platterOut = !!guest.platter && !more;
    if (more) guest.fish = guest.platter!.now.fish;
    const facts = { species: [fish.species], fruits: juice ? [this.jug!.fruit] : [], drink: null, perfect, burnt, pay };
    const visit = countPlate(state, guest, facts, more);
    const extra = { trending, regular: visit?.tip ?? 0, visit };
    const total = pay + garnish + juice + fog + cat + platter + extra.trending + extra.regular;
    if (reef) {
      state.reefLuxuryToppings[reef] -= 1;
      if (this.reefLeft() < 1) this.garnishOn = false;
    }
    state.served.push({ tier: fish.tier, species: fish.species, accuracy: acc, payout: total, craving, doneness: done, targetDoneness: order.doneness, streak: this.streak });
    this.recordReceipt(fish.species, { acc, burnt, base, pay, streakBonus, flipTip, juice, garnish, fog, cat, platter, perfect, trending, regular: extra.regular });
    this.earnings += total;
    if (juice) { this.jug!.poured += 1; this.showJug(); }
    const awards = recordPlate(pay + garnish, perfect, fish.species); // plate records leave the drink out
    this.grill.take(slotIdx);
    this.dressing[slotIdx] = emptyDressing();
    if (this.paint?.slot === slotIdx) this.paint = null;
    this.fishOnGrill[slotIdx]?.destroy();
    this.fishOnGrill[slotIdx] = null;
    if (this.selected === slotIdx) {
      this.selected = -1;
      if (device.now !== 'pad') this.pick = -1; // keepPick() moves a pad on from here
    }

    if (!more) this.seats[seat] = null;
    const v = this.seatViews[seat];

    // Plate it: the fish flies from the grill to its guest, then the rating pops.
    const plate = this.add.container(this.layout.slotX[slotIdx], GRATE_Y - 2).setDepth(35);
    const pg = this.add.graphics();
    pg.fillStyle(PALETTE.basaltDark).fillEllipse(0, 4, 30, 9);
    pg.fillStyle(0xf4ecd8).fillEllipse(0, 3, 28, 7);
    const pf = this.add.image(0, 0, cookedFish(this, fish.species, done));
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
        this.ratePlate(seat, { acc, pay, perfect, burnt, streakBonus, more });
        if (platterOut && this.festival) this.flash(this.festival.platterDone(platter), 'good', 2600);
        this.tipX = tx;
        const ranks = this.regulars!.served(seat, extra, !!juice || !!reef); // first, so the tips keep clear of what they say
        if (reef) this.popTip(tx, garnish, netKey(reef), juice ? 126 : 106);
        if (juice) this.popTip(tx, juice, ensureJuiceIcon(this, this.jug!.fruit), 106);
        if (cat) { const { x, y } = this.cat.tipAt; this.popTip(x, cat, pawTexture(this), y); this.cat.admire(v.sprite); }
        showAwards(this, [...awards, ...ranks]);
      },
    });
  }

  /** Rating popup over the guest once their plate lands. Unless there is `more` to come, they leave and the seat refills. */
  private ratePlate(seat: number, r: { acc: number; pay: number; perfect: boolean; burnt: boolean; streakBonus: number; more: boolean }) {
    const v = this.seatViews[seat];
    const { acc, pay, perfect, burnt, streakBonus } = r;
    const mood = burnt ? 'Burnt!' : perfect ? 'Perfect!' : acc >= 0.85 ? 'Great' : acc >= 0.6 ? 'Nice' : acc >= 0.35 ? 'Hmm...' : 'Yikes';
    const moodColor = burnt ? GLASS.rose : acc >= 0.6 ? GLASS.mint : acc >= 0.35 ? GLASS.amber : GLASS.rose;
    const line2 = burnt ? '\nno pay, rating down' : streakBonus > 0 ? `\nstreak +${Math.round(streakBonus * 100)}%` : '';
    // Mood + payout on a small navy glass card that floats up and fades (the guest's ticket is gone by now).
    const pop = asHud(this.add.container(v.sprite.x, 72).setDepth(30));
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
    if (r.more) {
      this.tweens.add({ targets: v.sprite, y: GUEST_FEET_Y - 5, duration: 110, yoyo: true, ease: 'Quad.easeOut' });
      return;
    }
    this.tweens.add({
      targets: v.sprite, alpha: 0, x: v.sprite.x + 30, duration: 500, delay: burnt ? 700 : 500,
      onComplete: () => { v.sprite.setVisible(false).setX(this.seatCX(seat)); this.time.delayedCall(500, () => this.seatNext(seat)); },
    });
  }

  // ---------- v0.8 fruit squeezing stand ----------
  /** Up close at the stand. The grill waits, like it does for the cutting board. */
  private openJuicer() {
    if (!this.jug || !this.grillReady || this.ending || this.pause?.paused || this.prep || this.juicer?.open) return;
    if (jugFull(this.jug)) { this.flash('The jug is full. Each guest you serve gets a glass.', 'info'); return; }
    this.juicer ??= new JuicerOverlay(this, {
      picked: (id) => { state.selectedFruitId = id; },
      squeezed: () => this.showJug(),
      closed: () => { this.showJug(); this.ui?.setPrepping(false); },
    });
    this.paint = null;
    this.ui?.setPrepping(true);
    this.juicer.show(this.jug);
  }

  /** Bring the stand, its label and the HUD pill in line with the jug. */
  private showJug() {
    const jug = this.jug!;
    this.stand?.show(jug);
    this.set3d?.sync();
    this.ui?.setJuice(jugFull(jug) ? { icon: this.textures.getBase64(ensureJuiceIcon(this, jug.fruit)), name: fruitById(jug.fruit).juice } : null, jug.pressed);
  }

  // ---------- v0.6 luxury reef garnish ----------
  private reefLeft(): number { return state.reefLuxuryToppings.abalone + state.reefLuxuryToppings.uni; }

  private toggleGarnish() {
    if (this.prep || this.ending || (!this.garnishOn && this.reefLeft() < 1)) return;
    this.garnishOn = !this.garnishOn;
    audio.click();
    this.flash(this.garnishOn ? 'Reef garnish on: each plate you serve uses one' : 'Reef garnish off', 'info', 1400);
  }

  /** A paired extra (glass of juice, reef garnish) lands on the counter beside the plate with its tip. */
  private popTip(x: number, tip: number, key: string, y: number) {
    const icon = this.add.image(0, 0, key).setOrigin(0, 0.5);
    if (icon.height > 18) icon.setScale(18 / icon.height);
    const label = text(this, icon.displayWidth + 3, 0, `+${money(tip)}`, { origin: [0, 0.5], color: GLASS.amber, bold: true, scale: 1.2 });
    const w = icon.displayWidth + 3 + label.width;
    const pop = asHud(this.add.container(Math.round(this.regulars!.tipX(x, w + 14) - w / 2), y).setDepth(47)); // on the counter, in front of the guest
    const bg = this.add.graphics();
    glassPanel(bg, -6, -9, w + 13, 18, { tone: 'night', radius: 9, alpha: 1.2 });
    pop.add([bg, icon, label]);
    const s = this.tweens;
    pop.setScale(0.3).setAlpha(0);
    s.add({ targets: pop, scale: 1, alpha: 1, duration: 200, delay: 140, ease: 'Back.easeOut', onStart: () => audio.clink() });
    s.add({ targets: icon, angle: { from: -14, to: 0 }, duration: 420, delay: 140, ease: 'Elastic.easeOut' });
    s.add({ targets: pop, y: y - 18, alpha: 0, duration: 700, delay: 1150, ease: 'Sine.easeIn', onComplete: () => pop.destroy() });
  }

  /** "PERFECT!" stamp slams onto the screen with a coin burst from the guest. */
  private perfectStamp(x: number, y: number) {
    audio.perfect();
    rumble('perfect');
    this.coinFx.explode(16, x, y);
    // Gold glass pill stamp. `scale: 3` is the font size, so the slam tweens object scale 2 -> 1.
    const stamp = asHud(this.add.container(248, 86).setDepth(45));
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
    if (!this.grillReady || this.finished || this.pause?.paused || this.prep) return;
    this.grill.lidClosed = !this.grill.lidClosed;
    audio.lid(!this.grill.lidClosed);
  }

  private select(i: number) {
    const slot = this.grill.slots[i];
    this.selected = slot?.fish ? i : -1;
    const guest = slot?.fish && this.seats[slot.seat];
    this.pick = guest ? slot.seat : -1;
    if (guest) turnToFish(guest, slot.fish!.id);
  }

  private applySeasoning(i: number) {
    if (this.prep) return;
    if (this.selected < 0) { this.flash(this.pickedGuest() ? NOT_COOKING : 'Select a fish on the grill first.', 'info'); return; }
    const slot = this.grill.slots[this.selected];
    if (slot.seasoning === SEASONINGS[i]) return;
    slot.seasoning = SEASONINGS[i];
    this.shakeSeasoning(this.selected, SEASONINGS[i]);
  }

  private applyTopping(i: number) {
    if (this.prep) return;
    if (this.selected < 0) { this.flash(this.pickedGuest() ? NOT_COOKING : 'Select a fish on the grill first.', 'info'); return; }
    const slot = this.grill.slots[this.selected];
    if (slot.topping === TOPPINGS[i]) return;
    slot.topping = TOPPINGS[i];
    this.drizzleTopping(this.selected, TOPPINGS[i]);
  }

  // ---------- v0.5 receipt ----------
  /** Split one plate's payout into receipt lines. The pieces always add up to `pay` plus the flat tips. */
  private recordReceipt(species: string, r: { acc: number; burnt: boolean; base: number; pay: number; streakBonus: number; flipTip: number; juice: number; garnish: number; fog: number; cat: number; platter: number; trending: number; regular: number; perfect: boolean }) {
    const pieces = receiptPieces({ ...r, list: speciesById(species).price, tightPack: state.tightPack });
    state.ledgerPlate({ species, ...pieces, juice: r.juice, garnish: r.garnish, fog: r.fog, cat: r.cat, platter: r.platter, trending: r.trending, regular: r.regular, perfect: r.perfect, missed: !r.perfect });
  }

  // ---------- v0.5 hands-on grill ----------
  /** Little floating callout over the grill ("EVEN COAT!", "CRISPY FLIP!", "+25°C"). */
  private popText(x: number, y: number, msg: string, color: number, big = false) {
    const t = text(this, x, y, msg, { origin: [0.5, 0.5], bold: true, color, shadow: false, scale: big ? 1.5 : 1.1 }).setDepth(46);
    t.setStroke('#140c10', big ? 3 : 2);
    const s0 = t.scaleX;
    t.setScale(s0 * 0.4);
    this.tweens.add({ targets: t, scale: s0, duration: 180, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 16, alpha: 0, duration: 650, delay: 520, ease: 'Sine.easeIn', onComplete: () => t.destroy() });
  }

  /** Fish-local size of the fillet on slot i (half extents). */
  private filletHalf(i: number): { hw: number; hh: number } {
    const img = this.fishOnGrill[i];
    return { hw: img ? img.displayWidth / 2 : 12, hh: img ? img.displayHeight / 2 : 5 };
  }

  /** Shaker tilts over the fillet and rains flakes; the flakes stay on the fish. */
  private shakeSeasoning(i: number, sea: (typeof SEASONINGS)[number]) {
    const d = this.dressing[i];
    d.specks = [];
    if (sea === 'Plain') { this.popText(this.layout.slotX[i], GRATE_Y - 24, 'Plain', GLASS.inkSoft); return; }
    const color = SEASONING_COLORS[sea];
    const fishId = this.grill.slots[i].fish?.id;
    // Stepping through the shakers quickly leaves only the last one's flakes.
    const still = () => this.grill.slots[i].fish?.id === fishId && this.grill.slots[i].seasoning === sea;
    const { hw, hh } = this.filletHalf(i);
    const shaker = makeShaker(this, color).setDepth(44).setPosition(this.layout.slotX[i] - 8, GRATE_Y - 34).setAngle(0);
    shaker.setAlpha(0);
    this.tweens.add({ targets: shaker, alpha: 1, x: this.layout.slotX[i] - 4, y: GRATE_Y - 26, angle: 150, duration: 140, ease: 'Back.easeOut' });
    this.tweens.add({ targets: shaker, angle: { from: 135, to: 165 }, x: '+=6', duration: 75, yoyo: true, repeat: 4, delay: 140 });
    this.tweens.add({ targets: shaker, alpha: 0, y: GRATE_Y - 36, duration: 160, delay: 900, onComplete: () => shaker.destroy() });
    audio.shaker();
    for (let k = 0; k < 22; k++) {
      this.time.delayedCall(150 + k * 30, () => {
        if (!still()) return;
        const fx = Phaser.Math.FloatBetween(-hw * 0.8, hw * 0.8), fy = Phaser.Math.FloatBetween(-hh * 0.6, hh * 0.6);
        const flake = this.add.image(shaker.x, shaker.y + 2, 'px').setTint(k % 4 === 0 ? shadeColor(color, 0.4) : color).setDepth(43);
        this.tweens.add({
          targets: flake, x: this.layout.slotX[i] + fx, y: GRATE_Y + 3 + fy, duration: 220, ease: 'Quad.easeIn',
          onComplete: () => { flake.destroy(); if (still()) d.specks.push({ x: fx, y: fy, c: k % 4 === 0 ? shadeColor(color, 0.4) : color }); },
        });
      });
    }
    this.time.delayedCall(880, () => { if (still()) this.popText(this.layout.slotX[i], GRATE_Y - 24, 'EVEN COAT!', 0xfff0c0); });
  }

  /** Squeeze bottle glides across the fillet drawing a zigzag ribbon of sauce. */
  private drizzleTopping(i: number, top: (typeof TOPPINGS)[number]) {
    const d = this.dressing[i];
    d.drizzle = [];
    d.drizzleAnim = null;
    if (top === 'None') return;
    const color = TOPPING_COLORS[top];
    d.drizzleColor = color;
    const { hw, hh } = this.filletHalf(i);
    const path: { x: number; y: number }[] = [];
    const n = 9;
    for (let k = 0; k < n; k++) path.push({ x: -hw * 0.75 + (k / (n - 1)) * hw * 1.5, y: (k % 2 ? 1 : -1) * hh * 0.45 });
    d.drizzleAnim = { path, t: 0 };
    const bottle = makeSauceBottle(this, color).setDepth(44).setPosition(this.layout.slotX[i] + path[0].x, GRATE_Y - 6).setAngle(160).setAlpha(0);
    this.tweens.add({ targets: bottle, alpha: 1, duration: 100 });
    this.tweens.add({ targets: bottle, x: this.layout.slotX[i] + path[n - 1].x, duration: 480, ease: 'Sine.easeInOut', delay: 60 });
    this.tweens.add({ targets: bottle, y: { from: GRATE_Y - 7, to: GRATE_Y - 3 }, duration: 55, yoyo: true, repeat: 4, delay: 60 });
    this.tweens.add({ targets: bottle, alpha: 0, y: GRATE_Y - 16, duration: 150, delay: 600, onComplete: () => bottle.destroy() });
    audio.drizzle();
    this.time.delayedCall(560, () => { if (this.grill.slots[i].topping === top) this.popText(this.layout.slotX[i], GRATE_Y - 24, 'DRIZZLED!', 0xfff0c0); });
  }

  /** Drag across a sauced fillet to paint more drizzle on it; also drives the cutting board. */
  private onPointerMove(ptr: Phaser.Input.Pointer) {
    if (this.prep) { if (ptr.isDown) this.prepPointer(ptr, false); return; }
    const p = this.paint;
    if (!p || !ptr.isDown) return;
    const sl = this.grill.slots[p.slot];
    if (!sl.fish || sl.topping === 'None' || this.grill.lidClosed) { this.paint = null; return; }
    const { hw, hh } = this.filletHalf(p.slot);
    const lx = ptr.worldX - this.layout.slotX[p.slot], ly = ptr.worldY - (GRATE_Y + 3);
    if (Math.abs(lx) > hw + 4 || Math.abs(ly) > hh + 6) return;
    const pt = { x: Phaser.Math.Clamp(lx, -hw, hw), y: Phaser.Math.Clamp(ly, -hh, hh) };
    const d = this.dressing[p.slot];
    const last = p.stroke[p.stroke.length - 1];
    if (last && Phaser.Math.Distance.Between(last.x, last.y, pt.x, pt.y) < 1.5) return;
    if (!p.stroke.length) {
      d.drizzle.push(p.stroke);
      if (d.drizzle.length > 6) d.drizzle.shift();
      d.drizzleColor = TOPPING_COLORS[sl.topping];
      audio.drizzle();
    }
    if (p.stroke.length < 40) p.stroke.push(pt);
  }

  /** F: flip the selected fillet, or else the first one whose ring is showing. */
  private flipKey() {
    if (!this.grillReady || this.prep) return;
    const all = this.grill.slots.map((_, k) => k);
    const order = this.selected >= 0 ? [this.selected, ...all] : all;
    const i = order.find((k) => this.grill.flipRing(k) !== null);
    if (i === undefined) {
      if (this.grill.lidClosed && this.grill.slots.some((sl) => sl.fish && !sl.flip)) this.flash('Open the lid to flip', 'info', 900);
      return;
    }
    this.doFlip(i);
  }

  /** Spatula flip: the fillet arcs up, lands seared side up with smoke, sparks and a callout. */
  private doFlip(i: number) {
    const grade: FlipGrade | null = this.grill.flip(i);
    if (!grade) return;
    const crispy = grade === 'crispy';
    if (crispy) countToward(state, 'flips');
    this.dressing[i].flipT = FLIP.arcMs / 1000;
    audio.flip(crispy);
    this.time.delayedCall(FLIP.arcMs * 0.85, () => {
      if (!this.grill.slots[i].fish) return;
      for (let k = 0; k < (crispy ? 10 : 6); k++) {
        const p = this.add.image(this.layout.slotX[i] + Phaser.Math.Between(-12, 12), GRATE_Y, 'smoke').setTint(0xf0ece8).setAlpha(0.7).setDepth(5).setScale(0.6);
        this.puffs.push({ s: p, vx: Phaser.Math.FloatBetween(-14, 14), vy: Phaser.Math.FloatBetween(-34, -16), life: 0, max: Phaser.Math.FloatBetween(0.7, 1.2) });
      }
      for (let k = 0; k < (crispy ? 14 : 7); k++) {
        const sp = this.add.image(this.layout.slotX[i] + Phaser.Math.Between(-14, 14), GRATE_Y + 4, 'px').setTint(k % 2 ? PALETTE.canola : PALETTE.tangerine).setDepth(6);
        this.puffs.push({ s: sp, vx: Phaser.Math.FloatBetween(-50, 50), vy: Phaser.Math.FloatBetween(-70, -30), life: 0, max: 0.45 });
      }
      if (crispy) this.cameras.main.shake(70, 0.003);
      this.popText(this.layout.slotX[i], GRATE_Y - 24, crispy ? 'CRISPY FLIP!' : 'NICE FLIP!', crispy ? 0xffd66a : 0xbff6ff, crispy);
    });
  }

  /** Bamboo fan: a quick wave, embers fly and the grill gets a +25°C burst. */
  private fanCoals() {
    if (!this.grillReady || this.finished || this.pause?.paused || this.prep) return;
    if (this.fanBusyFor > 0) return; // the fan is still mid-swing
    this.fanBusyFor = FAN.cooldownMs;
    this.grill.fan();
    audio.fan();
    this.set3d?.current?.fanned();
    this.tweens.killTweensOf(this.fan);
    this.fan.setAngle(-12);
    this.tweens.add({ targets: this.fan, angle: { from: -12, to: -48 }, duration: 90, yoyo: true, repeat: 1, ease: 'Sine.easeInOut', onComplete: () => this.fan.setAngle(-12) });
    for (const x of this.layout.emberX) this.emberFx.explode(14, x + Phaser.Math.Between(-10, 10), GRATE_Y + 12);
    this.popText(this.layout.fan.x - 4, this.layout.fan.y - 36, `+${FAN.heatC}°C`, 0xffb060);
  }

  // ---------- v0.5 trophy prep ----------
  private openPrep(seat: number) {
    const guest = this.seats[seat];
    if (!guest) return;
    const cx = 248, cy = 118, bw = 210, bh = 92;
    const root = this.add.container(0, 0).setDepth(60);
    const dim = asHud(this.add.graphics().fillStyle(0x05070c, 0.6).fillRect(0, 0, 480, 270));
    const board = this.add.graphics().setPosition(cx, cy);
    drawCuttingBoard(board, bw, bh);
    const fish = this.add.image(cx, cy + 2, fishTexture(guest.fish.species));
    const fit = Math.min(150 / fish.width, 54 / fish.height);
    fish.setTexture(cookedFish(this, guest.fish.species, 'Raw', fit / 2)).setScale(2);
    const title = text(this, cx, cy - bh / 2 - 12, `Trophy prep · ${speciesById(guest.fish.species).name}`, { origin: [0.5, 0.5], bold: true, color: 0xfff0c0, scale: 1.3 });
    title.setStroke('#140c10', 2);
    const hint = text(this, cx, cy + bh / 2 + 10, 'Swipe or click across the dotted lines to fillet it', { origin: [0.5, 0.5], color: GLASS.ink, shadow: true });
    const count = text(this, cx + bw / 2 - 10, cy - bh / 2 + 9, `0/${PREP.cuts}`, { origin: [1, 0.5], bold: true, color: 0x3a2208, shadow: false });
    root.add([dim, board, fish, title, hint, count]);
    const fw = fish.displayWidth, fh = fish.displayHeight;
    const lines: Prep['lines'] = [];
    for (let k = 0; k < PREP.cuts; k++) {
      const x = Math.round(cx - fw / 2 + (fw * (k + 1)) / (PREP.cuts + 1));
      const g = this.add.graphics();
      root.add(g);
      lines.push({ x, y0: cy + 2 - fh / 2 - 6, y1: cy + 2 + fh / 2 + 6, cut: false, g });
    }
    // It rests left of the first line, a short push away from the cuts.
    const knife = { x: lines[0].x - 16, y: cy + 2, shown: false, g: asHud(this.add.graphics()) };
    root.add(knife.g);
    root.setAlpha(0);
    this.tweens.add({ targets: root, alpha: 1, duration: 140 });
    board.setScale(0.85);
    this.tweens.add({ targets: board, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.prep = { guestSeat: seat, root, fish, lines, count, hint, knife, last: null, done: false };
    this.ui?.setPrepping(true);
    this.prepFrame = this.game.loop.frame;
    this.drawPrepLines();
    audio.click();
  }

  private drawPrepLines() {
    const pr = this.prep;
    if (!pr) return;
    const t = this.elapsed;
    for (const l of pr.lines) {
      asHud(l.g, !l.cut).clear();
      if (l.cut) {
        l.g.fillStyle(0x2a1208, 0.9).fillRect(l.x - 1, l.y0 + 6, 2, l.y1 - l.y0 - 12);
        l.g.fillStyle(0xffe6c0, 0.9).fillRect(l.x + 1, l.y0 + 6, 0.5, l.y1 - l.y0 - 12);
        continue;
      }
      const a = 0.65 + 0.35 * Math.sin(t * 8 + l.x);
      for (let y = l.y0; y < l.y1; y += 4) l.g.fillStyle(0xffffff, a).fillRect(l.x - 0.5, y, 1.5, 2);
      l.g.fillStyle(0xffd66a, a).fillTriangle(l.x - 3, l.y0 - 4, l.x + 3, l.y0 - 4, l.x, l.y0);
    }
  }

  /** Pointer on the cutting board: a click near a line or a swipe across it cuts it. */
  private prepPointer(ptr: Phaser.Input.Pointer, down: boolean) {
    const pr = this.prep;
    if (!pr || pr.done || (down && this.game.loop.frame === this.prepFrame)) return;
    pr.knife.shown = false;
    this.slice(pr, ptr.worldX, ptr.worldY, down);
  }

  /** The blade is at (x, y), just put down or dragged there from where it last was. */
  private slice(pr: Prep, x: number, y: number, down: boolean) {
    const prev = down ? null : pr.last;
    pr.last = { x, y };
    for (const l of pr.lines) {
      if (l.cut || y < l.y0 - 4 || y > l.y1 + 4) continue;
      const hit = prev ? (prev.x - l.x) * (x - l.x) <= 0 && Math.abs(prev.x - x) > 0.01 : Math.abs(x - l.x) <= 5;
      if (hit) this.cutLine(l);
    }
  }

  /** The stick or the held arrow keys carry the knife, and it cuts for as long as the cut button is down. */
  private moveKnife(dt: number) {
    const pr = this.prep!, k = pr.knife, s = padStick(this, 'L');
    const held = (a: 'left' | 'right' | 'up' | 'down') => Number(isHeld(this, a));
    const dx = s.x || held('right') - held('left'), dy = s.y || held('down') - held('up'), cutting = isHeld(this, 'cut') && !pr.done;
    if (device.now === 'pad' || dx || dy || cutting) k.shown = true;
    k.x = Phaser.Math.Clamp(k.x + dx * PREP.knifeSpeed * dt, KNIFE_AREA.x0, KNIFE_AREA.x1);
    k.y = Phaser.Math.Clamp(k.y + dy * PREP.knifeSpeed * dt, KNIFE_AREA.y0, KNIFE_AREA.y1);
    if (cutting) this.slice(pr, k.x, k.y, !pr.last);
    else if (k.shown) pr.last = null;
    k.g.clear().setVisible(k.shown);
    if (k.shown) drawKnife(k.g, k.x, k.y, cutting);
    pr.hint.setText(device.now === 'pad' ? `Move the knife with the left stick, hold ${promptWord('grill.fillet/cut')} across the dotted lines` : 'Swipe or click across the dotted lines to fillet it');
  }

  private cutLine(l: Prep['lines'][number]) {
    const pr = this.prep!;
    l.cut = true;
    audio.chop();
    const flash = this.add.graphics().fillStyle(0xffffff, 0.9).fillRect(l.x - 3, l.y0, 6, l.y1 - l.y0);
    pr.root.add(flash);
    this.tweens.add({ targets: flash, alpha: 0, scaleX: 2, duration: 160, onComplete: () => flash.destroy() });
    this.cameras.main.shake(60, 0.003);
    pr.fish.setY(pr.fish.y + 1);
    this.time.delayedCall(50, () => pr.fish.setY(pr.fish.y - 1));
    const n = pr.lines.filter((q) => q.cut).length;
    pr.count.setText(`${n}/${PREP.cuts}`);
    this.drawPrepLines();
    if (n < pr.lines.length) return;
    pr.done = true;
    audio.coin();
    this.popText(248, 118, 'FILLETED!', 0xffd66a, true);
    this.time.delayedCall(420, () => this.closePrep());
  }

  private closePrep() {
    const pr = this.prep;
    if (!pr) return;
    this.tweens.add({ targets: pr.root, alpha: 0, duration: 140, onComplete: () => pr.root.destroy() });
    this.prep = null;
    this.ui?.setPrepping(false);
    if (!this.finished) this.putOnGrill(pr.guestSeat);
  }

  private flash(msg: string, tone: Tone, ms?: number): void { laneNote(this, msg, ms, tone); }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.ending = true;
    this.ui?.setCloseEnabled(false);
    this.regulars?.close();
    audio.stopLoops();
    const here = [...this.seats.filter((s): s is Guest => !!s), ...this.queue], cooking = new Set(this.grill.slots.map((s) => s.fish?.id));
    state.unserved = here.filter(unfed).length;
    // v0.6: fish that never reached the grill stay raw in the cooler until you head out again, so the
    // Harbor's Special Orders board can take them. Everything else from today is gone.
    state.cooler = here.flatMap(fishWanted).filter((f) => !cooking.has(f.id));
    state.caught = [];
    goTo(this, 'NightSummary');
  }

  // ---------- loop ----------
  update(_t: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 0.05);
    if (this.lidRattle > 0) this.lidRattle = Math.max(0, this.lidRattle - dt);
    const frozen = !!this.pause?.paused;
    const set3d = this.set3d?.current;
    if (set3d) {
      set3d.setLive({
        heat: this.heat01(), lidClosed: this.grill.lidClosed, rattle: this.lidRattle, loaded: this.grill.slots.map((s) => !!s.fish),
        guests: this.seatViews.map((v) => (v.sprite.visible ? v.sprite.alpha : 0)),
      });
    } else this.art.update(frozen ? 0 : dt, this.grillReady ? this.heat01() : 0, this.grill.lidClosed);
    if (!frozen) this.festival?.update(dt, this.in3d);
    if (!frozen) this.cat.update(deltaMs / 1000);
    if (!this.grillReady || frozen) return;
    this.elapsed += dt;
    this.fanBusyFor -= deltaMs;
    if (this.prep) { this.moveKnife(dt); this.drawPrepLines(); this.updateSmoke(dt); return; } // the grill waits while you fillet
    if (this.juicer?.open) { this.juicer.update(dt); return; } // and while you squeeze juice
    if (this.regulars?.reading) return; // and while you read the wall
    this.grill.update(dt);
    for (const d of this.dressing) {
      if (d.flipT > 0) d.flipT = Math.max(0, d.flipT - dt);
      if (d.drizzleAnim) {
        d.drizzleAnim.t += dt / 0.5;
        if (d.drizzleAnim.t >= 1) { d.drizzle.push(d.drizzleAnim.path); d.drizzleAnim = null; }
      }
    }
    const onGrill = this.grill.slots.filter((sl) => sl.fish).length;
    const heat01 = (this.grill.temp - GRILL.tempMin) / (GRILL.tempMax - GRILL.tempMin);
    audio.setSizzle(this.ending ? 0 : (0.15 + heat01 * 0.85) * (onGrill ? 0.4 + onGrill * 0.2 : 0.25), this.grill.lidClosed);
    this.drawGrill();
    this.updateSmoke(dt);

    this.flames.forEach((f, i) => {
      f.setScale(1, 0.6 + heat01 * 1.2 + 0.25 * Math.sin(this.elapsed * 12 + i * 2)).setAlpha(0.5 + heat01 * 0.5);
      f.setVisible(!this.grill.lidClosed);
    });

    this.keepPick();
    const ui = this.ui!;
    const sel = this.selected >= 0 ? this.grill.slots[this.selected] : null;
    ui.setGauge(this.grill.tempC, heat01, this.grill.lidClosed);
    ui.setTray(sel ? SEASONINGS.indexOf(sel.seasoning) : -1, sel ? TOPPINGS.indexOf(sel.topping) : -1, !!sel);
    ui.setGarnish(this.garnishOn, state.reefLuxuryToppings.abalone, state.reefLuxuryToppings.uni);
    const lit = this.pickedGuest() ? this.pick : litSeat(this.grill.slots, this.selected);
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) ui.setTicket(i, this.ticketView(i, lit));
    this.spotlight.show(lit === null ? null : this.seatCX(lit), SEAT_COLORS[lit ?? 0], this.elapsed);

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
      this.flash('Everyone is fed. Closing up the grill...', 'good', AUTO_END_NIGHT_DELAY * 1000);
      this.time.delayedCall(AUTO_END_NIGHT_DELAY * 1000, () => this.finish());
    }
  }

  private drawGrill() {
    const g = this.grillG;
    g.clear();
    const closed = this.grill.lidClosed;
    const vent = this.art.ventColor();
    // In 3D the grill body and lid are behind this layer, so only the fish UI is drawn here.
    const flat = !this.in3d;
    const frames = !closed || (flat && this.grillArt.lidCoversFrames);
    if (flat) this.grillArt.body(g, vent, closed);

    for (let i = 0; i < this.grill.slots.length; i++) {
      const s = this.grill.slots[i];
      const img = this.fishOnGrill[i];
      const cx = this.layout.slotX[i];
      if (img && s.fish) {
        const d = donenessOf(s.cook);
        img.setTexture(cookedFish(this, s.fish.species, d, grillSize(s.fish))).setVisible(!this.grill.lidClosed);
        img.y = GRATE_Y + 3 + (s.cook > 5 ? Math.round(Math.sin(this.elapsed * 20 + i) * 0.6) : 0);
        // v0.5 flip arc: up and over (scaleY folds through 0) and back down onto the grate.
        const ft = this.dressing[i].flipT;
        if (ft > 0) {
          const k = 1 - ft / (FLIP.arcMs / 1000);
          img.y -= Math.sin(k * Math.PI) * 22;
          img.setScale(1, Math.max(0.08, Math.abs(Math.cos(k * Math.PI))));
          img.setAngle(Math.sin(k * Math.PI) * 14);
        } else img.setScale(1).setAngle(0);
        if (frames) g.fillStyle(SEAT_COLORS[s.seat]).fillRect(cx - 36, GRATE_Y - 18, 3, 6);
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
        if (this.selected === i && frames) {
          const color = SEAT_COLORS[s.seat];
          g.lineStyle(1, color, 1);
          g.strokeRoundedRect(cx - 38.5, GRATE_Y - 20.5, 77, 34, 5);
          g.fillStyle(color, 0.12).fillRoundedRect(cx - 38.5, GRATE_Y - 20.5, 77, 34, 5);
        }
      }
    }

    this.drawDressing();
    this.drawFlipRings();

    if (flat) this.grillArt.lid(g, vent, closed, this.lidRattle);
  }

  /** Grill marks after a flip, spice flakes and sauce ribbons, drawn over each fillet (lid open only). */
  private drawDressing() {
    const g = this.marksG.clear();
    if (this.grill.lidClosed) return;
    for (let i = 0; i < this.grill.slots.length; i++) {
      const s = this.grill.slots[i];
      const img = this.fishOnGrill[i];
      const d = this.dressing[i];
      if (!s.fish || !img || d.flipT > 0) continue;
      const cx = img.x, cy = img.y;
      const hw = img.displayWidth / 2, hh = Math.abs(img.displayHeight) / 2;
      if (s.flip) {
        // The fish has its own grill marks from Medium on, so these thin out to a glaze.
        const crispy = s.flip === 'crispy', seared = s.cook >= DONENESS_THRESHOLDS.Medium;
        for (let k = -1; k <= 1; k++) {
          const x = cx + k * hw * 0.42;
          if (seared) { if (crispy) g.lineStyle(0.5, 0xffd890, 0.45).lineBetween(x + 0.5, cy - hh * 0.4, x + 2.5, cy + hh * 0.2); continue; }
          g.lineStyle(crispy ? 1 : 0.75, 0x3c1c0e, crispy ? 0.8 : 0.55).lineBetween(x - 2.5, cy - hh * 0.6, x + 2.5, cy + hh * 0.6);
        }
      }
      for (const p of d.specks) g.fillStyle(p.c, 0.95).fillRect(Math.round(cx + p.x), Math.round(cy + p.y), 1, 1);
      const ribbon = (pts: { x: number; y: number }[]) => {
        if (pts.length < 2) return;
        g.lineStyle(2, shadeColor(d.drizzleColor, -0.35), 0.8).beginPath();
        g.moveTo(cx + pts[0].x, cy + pts[0].y + 0.5);
        for (const p of pts.slice(1)) g.lineTo(cx + p.x, cy + p.y + 0.5);
        g.strokePath();
        g.lineStyle(1.2, d.drizzleColor, 1).beginPath();
        g.moveTo(cx + pts[0].x, cy + pts[0].y);
        for (const p of pts.slice(1)) g.lineTo(cx + p.x, cy + p.y);
        g.strokePath();
      };
      for (const st of d.drizzle) ribbon(st);
      if (d.drizzleAnim) {
        // Reveal the zigzag up to t along its length.
        const path = d.drizzleAnim.path;
        const upto = Phaser.Math.Clamp(d.drizzleAnim.t, 0, 1) * (path.length - 1);
        const k = Math.floor(upto);
        const pts = path.slice(0, k + 1);
        if (k < path.length - 1) {
          const f = upto - k;
          pts.push({ x: Phaser.Math.Linear(path[k].x, path[k + 1].x, f), y: Phaser.Math.Linear(path[k].y, path[k + 1].y, f) });
        }
        ribbon(pts);
      }
    }
  }

  /** Golden flip ring tightening over a fillet as side 1 finishes, with a little spatula icon. */
  private drawFlipRings() {
    const g = this.ringG.clear();
    for (let i = 0; i < this.grill.slots.length; i++) {
      const k = this.grill.flipRing(i);
      if (k === null) continue;
      const cx = this.layout.slotX[i], cy = GRATE_Y + 3;
      const cook = this.grill.slots[i].cook;
      const late = cook > FLIP.sweet + FLIP.sweetWindow;
      const sweet = Math.abs(cook - FLIP.sweet) <= FLIP.sweetWindow;
      const fade = late ? Phaser.Math.Clamp(1 - (cook - FLIP.sweet - FLIP.sweetWindow) / (FLIP.ringUntil - FLIP.sweet - FLIP.sweetWindow), 0, 1) : 1;
      const minR = 13, r = Phaser.Math.Linear(30, minR, k);
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 14);
      // Sweet-spot target ring + the tightening ring.
      g.lineStyle(1, 0xffd66a, 0.45 * fade).strokeCircle(cx, cy, minR);
      if (sweet) g.fillStyle(0xffd66a, (0.12 + 0.12 * pulse) * fade).fillCircle(cx, cy, minR);
      g.lineStyle(4, 0xffb030, 0.25 * fade).strokeCircle(cx, cy, r);
      g.lineStyle(2, sweet ? 0xfff0a0 : 0xffcd5a, fade).strokeCircle(cx, cy, r);
      // Spatula badge at the ring's top-right.
      const bx = cx + 15, by = cy - 15;
      g.fillStyle(0x140c10, 0.85 * fade).fillCircle(bx, by, 6);
      g.lineStyle(0.5, 0xffd66a, fade).strokeCircle(bx, by, 6);
      g.fillStyle(0xd8dde4, fade).fillRect(bx - 3, by - 3.5, 4, 4);
      g.fillStyle(0x8a5a34, fade).fillRect(bx, by, 1.5, 4.5);
      g.fillStyle(0xffffff, 0.8 * fade).fillRect(bx - 2.5, by - 3, 1, 3);
    }
  }

  private updateSmoke(dt: number) {
    const closed = this.grill.lidClosed;
    const heat = (this.grill.temp - GRILL.tempMin) / (GRILL.tempMax - GRILL.tempMin);
    for (let i = 0; i < this.grill.slots.length; i++) {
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
        const p = this.add.image(this.layout.slotX[i] + Phaser.Math.Between(-8, 8), y, 'smoke').setTint(shade).setAlpha(0.6).setDepth(5).setScale(0.6);
        this.puffs.push({ s: p, vx: Phaser.Math.FloatBetween(-5, 5), vy: Phaser.Math.FloatBetween(-22, -12), life: 0, max: Phaser.Math.FloatBetween(1.2, 2) });
        this.set3d?.current?.cue(p.x, p.y, shade);
        if (heat > 0.5 && Math.random() < heat * 0.6) {
          const sp = this.add.image(this.layout.slotX[i] + Phaser.Math.Between(-12, 12), y + 4, 'px').setTint(Math.random() < 0.5 ? PALETTE.canola : PALETTE.tangerine).setDepth(6);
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
