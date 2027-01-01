// Night cycle, Location 2: the Coastal Food Truck. The view is from inside the kitchen, out through the serving window.
// The night opens with the Batch Bake on the workbench (knead, score, butter, bake, all on Space or a click) while the
// guests wait behind the shut window. Then the window opens for service: up to three guests at a time, each wanting a
// Po'Boy with a filling, a sauce and a garnish on tonight's bread. Drag the filling onto the roll, dress it and hand it
// through the window. Guests wait as long as it takes and nothing on a board times out.
//
// Every rule lives in systems/BatchBake.ts and systems/FoodTruck.ts (FoodTruckNight); this scene draws and takes input.
// The truck is pixel art (ui/truck/), replaced by render3d/TruckBackdrop3D when the 3D set is up; guests, dough, loaves,
// boards and plates stay in Phaser. The HUD, tickets, trays and the bake's card are HTML (ui/dom/truckOverlay.ts).
import Phaser from 'phaser';
import { AUTO_END_NIGHT_DELAY, MAX_SEATED_CUSTOMERS, SERVE_FLY_MS, STREAK_BONUS_PER_PLATE } from '../config/cookingData';
import { fishTexture, speciesById } from '../config/fishData';
import { fruitById } from '../config/fruitStandData';
import { GLASS, PALETTE } from '../config/gameConfig';
import { GARNISHES, GARNISH_COLORS, SAUCES, SAUCE_COLORS } from '../config/truckData';
import { state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { quickBakeOffered } from '../systems/BatchBake';
import { FoodTruckNight, fillingName, type TruckGuest, type TruckPlate } from '../systems/FoodTruck';
import { recordPlate } from '../systems/JournalSystem';
import { wallOf } from '../systems/Regulars';
import { FESTIVAL_HINT, festivalNight, platterView, type FestivalNight } from '../ui/festival/festivalNight';
import { showAwards } from '../ui/milestonePopup';
import { PauseMenu } from '../ui/PauseMenu';
import { asHud } from '../ui/hud';
import { GuestList } from '../ui/people/guests';
import { guestTexture, RegularNight, WallView } from '../ui/regulars/regularNight';
import { glassPanel, goTo, money, text } from '../ui/widgets';
import { onAction, rumble, setSteps, type ActionEvent } from '../ui/actions';
import { fillJug, jugFull, jugLevel, newJug, type Jug } from '../ui/cooking/juicerStand';
import { BOARD, BREAD_RACK, GUEST_FEET_Y, SEAT_X, SMOOTHIE_AT, type TruckLive, type TruckSetState } from '../ui/truck/layout';
import { COLD_RAIL, TruckArt } from '../ui/truck/truckArt';
import { dyed } from '../ui/dye';
import { Puffs, breadLook, type BreadLook } from '../ui/truck/bakeArt';
import type { BakeCard } from '../ui/truck/bakeCard';
import { BakeView } from '../ui/truck/bakeView';
import { BOARD_KEY, PoBoyView, ROLL_KEY, SHRIMP_TEXTURE, breadRack, ensureBreadTextures, fillingSprite } from '../ui/truck/poboyArt';
import { SmoothieStationArt, smoothieCup, smoothieCupTexture } from '../ui/truck/smoothieArt';
import { WindowSash } from '../ui/truck/windowSash';
import { attachBackdrop, backdropModule, captureArt, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { TruckBackdrop3D } from '../render3d/TruckBackdrop3D';
import { NightCat, pawTexture } from '../ui/cat/nightCat';
import { TruckOverlay, hexCss, mountTruckEmptyNight, type TruckTicketView } from '../ui/dom/truckOverlay';
import { SmoothieOverlay } from '../ui/dom/smoothieOverlay';
import { laneNote, type Tone } from '../ui/dom/toastLane';

const TRUCK_3D = backdropModule<TruckSetState>(() => import('../render3d/TruckBackdrop3D').then((m) => m.TruckBackdrop3D));

const SEAT_COLORS = [PALETTE.turquoise, PALETTE.tangerine, 0xe86a8a];
const BOARD_CY = BOARD.y + BOARD.h / 2;
/** The steel sill under the window, where the cat sits. */
const SILL_Y = 117;
/** The longest frame the night advances by, in seconds. A press can't be later than this after its frame either. */
const MAX_DT = 0.05;
/** Seconds the finished batch is shown before the window opens. */
const RESULT_TIME = 2.6;
/** How long the bench takes to roll away and the window to open, in ms. */
const OPEN_MS = 520;

export class FoodTruckScene extends Phaser.Scene {
  /** Tonight's rules: bake, line, boards and pay. Read by the smoke test. */
  night!: FoodTruckNight;
  /** Tonight's Smoothie Station jug, null without the station. */
  jug: Jug | null = null;
  /** The window seat whose ticket is picked, or -1. */
  selected = -1;
  private seatSprites: Phaser.GameObjects.Image[] = [];
  private faces = new GuestList();
  private boards: PoBoyView[] = [];
  /** The boards and their dressing, away while the workbench is out. */
  private boardImgs: Phaser.GameObjects.Image[] = [];
  private boardG!: Phaser.GameObjects.Graphics;
  private bakeView: BakeView | null = null;
  private bakeCard: BakeCard | null = null;
  private sash: WindowSash | null = null;
  /** What is holding the bake's button down. */
  private heldBy: 'button' | 'pointer' | null = null;
  /** When the last frame was drawn, in ms: a press between frames counts from here. */
  private frameAt = 0;
  /** Seconds the finished batch has been on show. */
  private resultFor = 0;
  /** The window is open: guests are ordering. */
  private serving = false;
  /** 1 while the workbench is out and the window is shut, 0 in service. */
  private setup = { k: 0 };
  private bread: BreadLook | null = null;
  private hopIn = 0;
  private bin: { key: string; sprite: Phaser.GameObjects.Container | null } = { key: '', sprite: null };
  private drag: { seat: number; sprite: Phaser.GameObjects.Container } | null = null;
  private puffs!: Puffs;
  private steamAcc = 0;
  private icons = new Map<string, string>();
  private coinFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private art: TruckArt | null = null;
  private station: SmoothieStationArt | null = null;
  /** 2D scenery, hidden while the 3D set is up. */
  private flatArt: Phaser.GameObjects.GameObject[] = [];
  private set3d: BackdropHandle<TruckSetState, TruckBackdrop3D> | null = null;
  private festival: FestivalNight | null = null;
  private ui: TruckOverlay | null = null;
  private blender: SmoothieOverlay | null = null;
  private pause: PauseMenu | null = null;
  private wall!: WallView;
  private regulars: RegularNight | null = null;
  /** Where the last plate landed. */
  private tipX = 0;
  /** False on an empty night: no guests, no bread and a cold oven. */
  private lit = false;
  private ending = false;
  private finished = false;
  private cat!: NightCat;

  constructor() { super('FoodTruck'); }

  init(): void {
    this.night = new FoodTruckNight(state);
    this.jug = state.hasSmoothieStation ? newJug(fruitById(state.selectedFruitId).id) : null;
    this.selected = -1;
    this.seatSprites = [];
    this.boards = [];
    this.boardImgs = [];
    this.bakeView = null;
    this.bakeCard = null;
    this.sash = null;
    this.heldBy = null;
    this.frameAt = performance.now();
    this.resultFor = 0;
    this.serving = false;
    this.setup = { k: 0 };
    this.bread = null;
    this.hopIn = 1;
    this.bin = { key: '', sprite: null };
    this.drag = null;
    this.steamAcc = 0;
    this.art = null;
    this.station = null;
    this.flatArt = [];
    this.festival = null;
    this.set3d = null;
    this.ui = null;
    this.blender = null;
    this.pause = null;
    this.regulars = null;
    this.lit = false;
    this.ending = false;
    this.finished = false;
    state.batchTonight = null;
    state.resetNightLedger();
    state.served = [];
    state.unserved = 0;
  }

  create(): void {
    this.cameras.main.fadeIn(400, 23, 20, 28);
    audio.setAmbient('night');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => audio.stopLoops());
    setSteps(this, () => (this.finished ? null : !this.lit ? 'night.closed' : this.blender?.open ? 'truck.smoothie' : this.serving ? 'truck.window' : 'truck.bake'));
    ensureBreadTextures(this);
    this.puffs = new Puffs(this);
    this.art = this.scenery(() => new TruckArt(this));
    this.festival = festivalNight(this, 'truck', state.day, (build) => this.scenery(build));
    this.wall = this.scenery(() => new WallView(this, 'truck'));
    const jug = this.jug;
    if (jug) this.station = this.scenery(() => new SmoothieStationArt(this, jug));

    if (!this.night.total) {
      this.makeCat();
      this.attach3d();
      mountTruckEmptyNight(this, () => this.finish());
      return;
    }
    this.lit = true;
    this.setup.k = 1;
    this.makeSeats();
    this.makeCat();
    this.makeBoards();
    this.makeBin();
    this.makeUi();
    this.makeBake();
    this.coinFx = this.add.particles(0, 0, 'coin', {
      speed: { min: 60, max: 150 }, angle: { min: 220, max: 320 }, gravityY: 360, lifespan: { min: 600, max: 900 },
      rotate: { min: 0, max: 360 }, emitting: false,
    }).setDepth(40);
    this.pause = new PauseMenu(this, () => !this.ending, this.ui!.pauseHost);
    this.attach3d();
  }

  // ---------- 3D set ----------
  /** Build 2D art that the 3D set replaces. */
  private scenery<T>(build: () => T): T {
    const { result, objects } = captureArt(this, build);
    this.flatArt.push(...objects);
    return result;
  }

  private attach3d(): void {
    this.set3d = attachBackdrop<TruckSetState, TruckBackdrop3D>(this, {
      module: TRUCK_3D,
      state: () => ({
        live: this.live(), cat: this.cat.stage, truck: state.truckLook, festival: this.festival?.dress ?? null, wall: wallOf(state),
        smoothie: this.jug && { fruit: this.jug.fruit, mix: this.jug.mix ?? null, level: jugLevel(this.jug) },
      }),
      on3d: (on) => { this.cat.set3d(on); showArt(this, this.flatArt, !on); },
    });
  }

  /** The oven idles hot, roars while the loaves colour, and stays warm for the rest of the batch. */
  private live(): TruckLive {
    const { bake } = this.night;
    return { glow: !this.lit ? 0 : bake?.crust ? 0.65 + 0.35 * (bake.crust / 100) : 0.45, bench: this.setup.k };
  }

  // ---------- setup ----------
  private makeSeats(): void {
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      this.seatSprites.push(this.add.image(SEAT_X[i], GUEST_FEET_Y, '__DEFAULT').setOrigin(0.5, 1).setDepth(2).setVisible(false));
      // The guest's click area. Their ticket sits on top of its upper part and forwards clicks here.
      const zone = this.add.zone(SEAT_X[i], 62, 150, 96).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.select(i));
    }
  }

  /** For the smoke run, and the console. */
  get catPlay() { return this.cat.play; }

  /** The cat has the sill between the second and third guest. */
  private makeCat(): void {
    this.cat = new NightCat(this, {
      floor: SILL_Y, depth: 4,
      food: () => SEAT_X.map((x) => ({ x: x - BOARD.w / 2, y: BOARD.y, w: BOARD.w, h: BOARD.h })),
      live: () => this.lit && !this.finished && !this.pause?.paused && !this.blender?.open && !this.regulars?.reading,
      // During the Batch Bake a press anywhere works the dough.
      grab: () => !this.busy(),
    });
  }

  private makeBoards(): void {
    this.boardG = asHud(this.add.graphics().setDepth(9));
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      this.boardImgs.push(this.add.image(SEAT_X[i], BOARD_CY, BOARD_KEY).setDepth(9));
      const view = new PoBoyView(this, SEAT_X[i], BOARD_CY - 1);
      view.root.setDepth(10);
      this.boards.push(view);
      const zone = this.add.zone(SEAT_X[i], BOARD_CY, BOARD.w, BOARD.h).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.select(i));
    }
  }

  /** The cold rail holds the selected guest's filling; drag it onto their roll. */
  private makeBin(): void {
    const zone = this.add.zone(COLD_RAIL.x + COLD_RAIL.w / 2, COLD_RAIL.y + COLD_RAIL.h / 2, COLD_RAIL.w, COLD_RAIL.h).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', (ptr: Phaser.Input.Pointer) => { if (ptr.leftButtonDown()) this.startDrag(ptr); });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (ptr: Phaser.Input.Pointer) => this.drag?.sprite.setPosition(ptr.worldX, ptr.worldY));
    const up = (ptr: Phaser.Input.Pointer) => this.endDrag(ptr);
    this.input.on(Phaser.Input.Events.POINTER_UP, up);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, up);
  }

  private makeUi(): void {
    this.ui = new TruckOverlay(this, {
      closeUp: () => this.finish(),
      ticket: (i) => this.select(i),
      dish: (seat, i) => this.pickDish(seat, i),
      fill: () => this.fillSelected(),
      sauce: (i) => this.sauce(i),
      garnish: (i) => this.garnish(i),
      serve: () => this.serve(),
      smoothie: () => this.openStation(),
    }, { sauce: SAUCES.map((s) => hexCss(SAUCE_COLORS[s])), garnish: GARNISHES.map((g) => hexCss(GARNISH_COLORS[g])) }, !!this.jug);
    this.cat.mountButtons(this.ui.catHost);
    if (this.jug) {
      const { x, y, w, h } = SMOOTHIE_AT;
      this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.openStation());
      this.showJug();
    }

    this.regulars = new RegularNight(this, 'truck', this.wall, {
      free: () => !this.busy() && !this.ending && !this.drag,
      opened: () => {},
      closed: () => {},
      hung: () => this.set3d?.sync(),
      popTip: (tip, key) => this.popTip(this.tipX, tip, key, 107),
    });

    onAction(this, (e) => this.act(e));
  }

  private act(e: ActionEvent): void {
    if (this.blender?.open) { this.blender.act(e); return; }
    if (e.id === 'bake' && !e.down) { this.letGo('button'); return; }
    if (!e.down) return;
    if (e.id === 'pause') { this.pause?.toggle(); return; }
    if (e.id === 'closeUp') { this.finish(); return; }
    if (this.ending) return;
    switch (e.id) {
      case 'bake': this.pressBake(e.stamp, 'button'); break;
      case 'quickBake': if (quickBakeOffered(state)) this.quickBake(); break;
      case 'nextDish': this.nextDish(); break;
      case 'fill': this.fillSelected(); break;
      case 'sauce': this.sauce(this.next(SAUCES, 'sauce')); break;
      case 'garnish': this.garnish(this.next(GARNISHES, 'garnish')); break;
      case 'serve': this.serve(); break;
      case 'smoothies': this.openStation(); break;
      case 'guestPrev': this.step(-1, e); break;
      case 'guestNext': this.step(1, e); break;
    }
  }

  /** The one after what is on the picked roll now, around and around. */
  private next(all: readonly string[], what: 'sauce' | 'garnish'): number {
    const seat = this.seat();
    return (all.indexOf((seat >= 0 && this.night.boards[seat][what]) || '') + 1) % all.length;
  }

  /** Arrow keys go from guest to guest and leave a platter's dishes to Q. The D-pad has no such button, so it stops at each dish. */
  private step(dir: 1 | -1, e: ActionEvent): void {
    if (e.device === 'keys') { this.cycle(dir); return; }
    if (this.busy()) return;
    const stops = this.night.seats.flatMap((g, seat) => (!g ? [] : g.platter ? g.platter.dishes.flatMap((d, dish) => (d.acc === null ? [{ seat, dish }] : [])) : [{ seat, dish: 0 }]));
    const at = stops.findIndex((s) => s.seat === this.selected && s.dish === (this.night.seats[s.seat]!.platter?.current ?? 0));
    if (!stops.length || (stops.length === 1 && at === 0)) return;
    const to = stops[at < 0 ? 0 : (at + dir + stops.length) % stops.length];
    audio.click();
    this.selected = to.seat;
    this.night.pickDish(to.seat, to.dish);
  }

  // ---------- the Batch Bake ----------
  private makeBake(): void {
    this.night.startBake();
    this.sash = new WindowSash(this);
    this.bakeView = new BakeView(this, this.puffs);
    this.bakeCard = this.ui!.openBake({
      press: (stamp) => this.pressBake(stamp, 'pointer'),
      release: () => this.letGo('pointer'),
      quick: quickBakeOffered(state) ? () => this.quickBake() : null,
    });
    // The first guests wait at the glass; their orders come once it opens.
    this.seatSprites.slice(0, this.night.queue.length).forEach((s, i) => this.dress(s, this.night.queue[i]).setVisible(true));
    for (const o of this.boardImgs) o.setAlpha(0);

    this.input.on(Phaser.Input.Events.POINTER_DOWN, (ptr: Phaser.Input.Pointer) => { if (ptr.leftButtonDown()) this.pressBake(ptr.event.timeStamp, 'pointer'); });
    const drop = () => this.letGo('pointer');
    for (const type of [Phaser.Input.Events.POINTER_UP, Phaser.Input.Events.POINTER_UP_OUTSIDE, Phaser.Input.Events.GAME_OUT]) this.input.on(type, drop);
    const blur = () => { if (this.heldBy) this.letGo(this.heldBy); };
    window.addEventListener('blur', blur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('blur', blur));
  }

  /** The one button. `stamp` is the event's own time, so a press between frames is graded for when it happened. */
  private pressBake(stamp: number, by: 'button' | 'pointer'): void {
    const { bake } = this.night;
    if (!bake || this.night.open || this.finished || this.pause?.paused) return;
    this.heldBy = by;
    const { step, marker } = bake;
    const grade = bake.press(Phaser.Math.Clamp((stamp - this.frameAt) / 1000, 0, MAX_DT));
    this.bakeView!.pressed(step, marker, grade, bake);
    if (grade === 'perfect') { rumble('perfect'); this.seatSprites.forEach((s, i) => this.hop(s, i * 70)); }
  }

  private letGo(by: 'button' | 'pointer'): void {
    if (this.heldBy !== by) return;
    this.heldBy = null;
    this.night.bake?.release();
  }

  private quickBake(): void {
    if (this.night.open || this.finished || this.pause?.paused) return;
    audio.click();
    this.night.bake!.skip();
    this.bakeView!.skipped();
  }

  /** While the bread is made, and for a moment after it, the window stays shut. */
  private updateBake(dt: number): void {
    const bake = this.night.bake!, pulls = bake.pulls.length;
    this.night.update(dt);
    // A tray nobody pulled came out by itself.
    if (bake.pulls.length > pulls) this.bakeView!.pressed('bake', 1, bake.pulls[pulls], bake);
    this.bakeView!.update(dt, bake);
    this.bakeCard!.show(bake);
    this.hopIn -= dt;
    if (this.hopIn <= 0) { this.hopIn = Phaser.Math.FloatBetween(0.9, 2); this.hop(Phaser.Math.RND.pick(this.seatSprites)); }
    if (!this.night.open) return;
    if (!state.batchTonight) this.showBatch();
    this.resultFor += dt;
    if (this.resultFor >= (bake.quick ? RESULT_TIME / 2 : RESULT_TIME)) this.openWindow();
  }

  /** The tray is out: tonight's bread has a name. */
  private showBatch(): void {
    const bake = this.night.bake!, batch = bake.batch!;
    state.batchTonight = batch.id;
    this.bread = breadLook(batch.id, this.bakeView!.crust);
    this.bakeCard!.result(batch);
    if (batch.id === 'golden') { audio.perfect(); this.coinFx.explode(18, 343, 150); } else audio.chime();
    this.seatSprites.forEach((s, i) => this.hop(s, 150 + i * 90));
  }

  /** The bench rolls away, the glass slides up and the first guests order. */
  private openWindow(): void {
    this.serving = true;
    const bread = this.bread!;
    this.bakeCard!.close();
    this.bakeView!.clear(bread, OPEN_MS);
    this.ui!.startService(this.night.bake!.batch!);
    audio.lid(true);
    this.tweens.add({ targets: this.setup, k: 0, duration: OPEN_MS, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: this.boardImgs, alpha: 1, duration: 260, delay: OPEN_MS - 260 });
    const rack = breadRack(this, bread).setDepth(10).setAlpha(0);
    this.tweens.add({ targets: rack, alpha: 1, y: { from: BREAD_RACK.y - 6, to: BREAD_RACK.y }, duration: 240, delay: OPEN_MS - 80, ease: 'Bounce.easeOut' });
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) this.time.delayedCall(OPEN_MS + i * 160, () => this.seatNext(i));
    if (this.night.queue.some((g) => g.platter)) this.flash(FESTIVAL_HINT, 'info', 4500);
  }

  // ---------- guests ----------
  private dress(s: Phaser.GameObjects.Image, g: TruckGuest): Phaser.GameObjects.Image { return s.setTexture(guestTexture(this, g.regular, this.faces.next())); }

  /** A cheerful little jump. */
  private hop(s: Phaser.GameObjects.Image, delay = 0): void {
    if (s.visible && !this.tweens.isTweening(s)) this.tweens.add({ targets: s, y: GUEST_FEET_Y - 5, duration: 110, delay, yoyo: true, ease: 'Quad.easeOut' });
  }

  private seatNext(i: number): void {
    const guest = this.finished ? null : this.night.seatNext(i);
    if (!guest) return;
    this.regulars!.arrived(i, guest.regular);
    const s = this.seatSprites[i];
    if (s.visible) this.hop(s);
    else {
      this.dress(s, guest).setVisible(true).setAlpha(0).setPosition(SEAT_X[i], GUEST_FEET_Y + 10);
      this.tweens.add({ targets: s, alpha: 1, y: GUEST_FEET_Y, duration: 300, ease: 'Back.easeOut' });
    }
    // Their roll hops over from the cooling rack.
    const { root } = this.boards[i];
    this.tweens.add({ targets: root, x: { from: BREAD_RACK.x + BREAD_RACK.w / 2, to: SEAT_X[i] }, duration: 260, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: root, y: { from: BOARD_CY - 1, to: BOARD_CY - 18 }, duration: 130, yoyo: true, ease: 'Sine.easeOut' });
    if (this.selected < 0) this.selected = i;
  }

  /** Can the player act on the kitchen right now? */
  private busy(): boolean { return !this.serving || this.finished || !!this.pause?.paused || !!this.blender?.open || !!this.regulars?.reading; }

  private select(i: number): void {
    if (this.busy() || !this.night.seats[i]) return;
    if (this.selected !== i) audio.click();
    this.selected = i;
  }

  /** Work on dish i of a platter. */
  private pickDish(seat: number, i: number): void {
    if (this.busy() || !this.night.seats[seat]) return;
    this.select(seat);
    if (this.night.pickDish(seat, i)) audio.click();
  }

  /** Q walks through the dishes still to make on the picked platter. */
  private nextDish(): void {
    const seat = this.seat(), p = seat < 0 ? null : this.night.seats[seat]!.platter;
    if (!p) return;
    const n = p.dishes.length, next = Array.from({ length: n }, (_, k) => (p.current + 1 + k) % n).find((i) => p.dishes[i].acc === null);
    if (next !== undefined) this.pickDish(seat, next);
  }

  /** Arrow keys walk the selection along the window. */
  private cycle(dir: number): void {
    for (let k = 1; k <= MAX_SEATED_CUSTOMERS; k++) {
      const i = (this.selected + dir * k + MAX_SEATED_CUSTOMERS * 2) % MAX_SEATED_CUSTOMERS;
      if (this.night.seats[i]) { this.select(i); return; }
    }
  }

  /** The selected seat if someone is standing there. */
  private seat(): number { return this.selected >= 0 && this.night.seats[this.selected] ? this.selected : -1; }

  private fillingId(g: TruckGuest): string { return g.order.filling.kind === 'fish' ? g.order.filling.fish.species : 'shrimp'; }

  private icon(key: string): string {
    let src = this.icons.get(key);
    if (!src) this.icons.set(key, src = this.textures.getBase64(key));
    return src;
  }

  private ticketView(i: number): TruckTicketView | null {
    const g = this.night.seats[i];
    if (!g) return null;
    const o = g.order, b = this.night.boards[i];
    const fish = o.filling.kind === 'fish' ? o.filling.fish : null;
    return {
      guest: g.name,
      filling: fish ? speciesById(fish.species).shortName : 'Shrimp',
      dish: fillingName(o.filling),
      icon: this.icon(fish ? fishTexture(fish.species) : SHRIMP_TEXTURE),
      craving: !!fish && state.craves(fish),
      sauce: o.sauce, garnish: o.garnish,
      sauceColor: hexCss(SAUCE_COLORS[o.sauce]), garnishColor: hexCss(GARNISH_COLORS[o.garnish]),
      done: { filling: b.filled, sauce: b.sauce, garnish: b.garnish },
      ready: this.night.ready(i),
      selected: i === this.selected,
      platter: platterView(g.platter, (d) => {
        const f = d.fish.species;
        return { name: speciesById(f).shortName, icon: this.icon(fishTexture(f)), started: d.work.filled || !!d.work.sauce || !!d.work.garnish };
      }),
    };
  }

  // ---------- building ----------
  /** The seat being worked on. Says so and gives -1 when no ticket is picked. */
  private prepSeat(): number {
    const seat = this.seat();
    if (seat < 0) this.flash('Pick a ticket first', 'info');
    return seat;
  }

  private startDrag(ptr: Phaser.Input.Pointer): void {
    if (this.busy() || this.drag) return;
    const seat = this.prepSeat();
    if (seat < 0) return;
    if (this.night.boards[seat].filled) { this.flash('That roll already has its filling', 'info'); return; }
    const sprite = fillingSprite(this, this.fillingId(this.night.seats[seat]!), ptr.worldX, ptr.worldY).setDepth(50);
    this.drag = { seat, sprite };
    audio.click();
  }

  private endDrag(ptr: Phaser.Input.Pointer): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    const over = SEAT_X.findIndex((x) => Math.abs(ptr.worldX - x) <= BOARD.w / 2 + 4 && Math.abs(ptr.worldY - BOARD_CY) <= BOARD.h / 2 + 8);
    if (over === d.seat && this.fill(d.seat)) { d.sprite.destroy(); return; }
    if (over >= 0 && over !== d.seat) this.flash('That roll is for someone else', 'info');
    const home = { x: COLD_RAIL.x + COLD_RAIL.w / 2, y: COLD_RAIL.y + COLD_RAIL.h / 2 };
    this.tweens.add({ targets: d.sprite, ...home, alpha: 0, duration: 180, onComplete: () => d.sprite.destroy() });
  }

  private fill(seat: number): boolean {
    if (!this.night.fill(seat)) return false;
    audio.chop();
    const { root } = this.boards[seat];
    this.tweens.killTweensOf(root);
    root.setX(SEAT_X[seat]);
    this.tweens.add({ targets: root, y: { from: BOARD_CY - 3, to: BOARD_CY - 1 }, duration: 160, ease: 'Bounce.easeOut' });
    return true;
  }

  private fillSelected(): void {
    if (this.busy()) return;
    const seat = this.prepSeat();
    if (seat < 0) return;
    if (this.night.boards[seat].filled) { this.flash('That roll already has its filling', 'info'); return; }
    this.fill(seat);
  }

  private sauce(i: number): void {
    if (this.busy()) return;
    const seat = this.prepSeat();
    if (seat >= 0 && this.night.sauce(seat, SAUCES[i])) audio.drizzle();
  }

  private garnish(i: number): void {
    if (this.busy()) return;
    const seat = this.prepSeat();
    if (seat >= 0 && this.night.garnish(seat, GARNISHES[i])) audio.shaker();
  }

  /** What the selected Po'Boy still needs before it can go out. */
  private missing(seat: number): string {
    const b = this.night.boards[seat];
    const need = [!b.filled && 'the filling', !b.sauce && 'a sauce', !b.garnish && 'a garnish'].filter(Boolean);
    return need.length ? `Still needs ${need.join(', ').replace(/, ([^,]*)$/, ' and $1')}` : 'Out of shrimp for that order';
  }

  // ---------- serving ----------
  private serve(): void {
    if (this.busy()) return;
    const seat = this.prepSeat();
    if (seat < 0) return;
    if (!this.night.ready(seat)) { this.flash(this.missing(seat), 'warn'); return; }
    const fly = this.boards[seat].snapshot().setDepth(35);
    const plate = this.night.serve(seat, { tightPack: state.tightPack, smoothie: !!this.jug && jugFull(this.jug), fruits: this.jug ? [this.jug.fruit, this.jug.mix ?? this.jug.fruit] : [], bread: this.night.bake?.batch?.tip });
    if (!plate) { fly.destroy(); return; }
    const { filling } = plate.guest.order, species = filling.kind === 'fish' ? filling.fish.species : undefined;
    const awards = recordPlate(plate.pay, plate.perfect, species);
    if (plate.smoothie > 0 && this.jug) { this.jug.poured += 1; this.showJug(); }
    if (!plate.more) {
      this.selected = -1;
      this.cycle(1);
    }

    // The Po'Boy goes out through the window to its guest, then the rating pops.
    const v = this.seatSprites[seat];
    const sx = fly.x, sy = fly.y, tx = v.x, ty = v.y - 26;
    this.tweens.addCounter({
      from: 0, to: 1, duration: SERVE_FLY_MS, ease: 'Sine.easeInOut',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        fly.setPosition(Phaser.Math.Linear(sx, tx, t), Phaser.Math.Linear(sy, ty, t) - Math.sin(t * Math.PI) * 26);
      },
      onComplete: () => {
        fly.destroy();
        this.ratePlate(seat, plate);
        if (plate.guest.platter && !plate.more && this.festival) this.flash(this.festival.platterDone(plate.platter), 'good', 2600);
        this.tipX = tx;
        const ranks = this.regulars!.served(seat, plate, plate.bread > 0 || plate.smoothie > 0); // first, so the tips keep clear of what they say
        if (plate.bread > 0) this.popTip(tx, plate.bread, dyed(this, ROLL_KEY, this.bread!.tint), 107);
        if (plate.smoothie > 0 && this.jug) this.popTip(tx, plate.smoothie, smoothieCupTexture(this, this.jug.fruit, this.jug.mix), 88);
        if (plate.cat > 0) { const { x, y } = this.cat.tipAt; this.popTip(x, plate.cat, pawTexture(this), y); this.cat.admire(v); }
        showAwards(this, [...awards, ...ranks]);
      },
    });
  }

  /** Rating popup over the guest once the Po'Boy lands. With their whole order out, they leave and the next in line steps up. */
  private ratePlate(seat: number, p: TruckPlate): void {
    const v = this.seatSprites[seat];
    const mood = p.perfect ? 'Perfect!' : p.acc >= 0.85 ? 'Great' : p.acc >= 0.6 ? 'Nice' : p.acc >= 0.35 ? 'Hmm...' : 'Yikes';
    const moodColor = p.acc >= 0.6 ? GLASS.mint : p.acc >= 0.35 ? GLASS.amber : GLASS.rose;
    const line2 = p.streakBonus > 0 ? `\nstreak +${Math.round(p.streakBonus * 100)}%` : '';
    const pop = asHud(this.add.container(v.x, 62).setDepth(30));
    const pt = text(this, 0, 0, `${mood} +${money(p.pay)}${line2}`, { origin: [0.5, 0.5], color: moodColor, align: 1, bold: true });
    const pw = pt.width + 12, ph = pt.height + 5;
    const pbg = this.add.graphics();
    glassPanel(pbg, -pw / 2, -ph / 2, pw, ph, { tone: 'night', radius: Math.min(ph / 2, 6) });
    pop.add([pbg, pt]);
    this.tweens.add({ targets: pop, y: 40, alpha: 0, duration: 1400, delay: 400, onComplete: () => pop.destroy() });
    audio.coin();
    if (p.perfect) this.perfectStamp(v.x, v.y - 30);
    if (p.more) { this.hop(v); return; }
    this.tweens.add({
      targets: v, alpha: 0, x: v.x + 30, duration: 500, delay: 500,
      onComplete: () => { v.setVisible(false).setX(SEAT_X[seat]); this.time.delayedCall(500, () => this.seatNext(seat)); },
    });
  }

  /** A flat tip pops up by the guest with a picture of what earned it. */
  private popTip(x: number, tip: number, key: string, y: number): void {
    const icon = this.add.image(0, 0, key).setOrigin(0, 0.5);
    if (icon.height > 18) icon.setScale(18 / icon.height);
    const label = text(this, icon.displayWidth + 3, 0, `+${money(tip)}`, { origin: [0, 0.5], color: GLASS.amber, bold: true, scale: 1.2 });
    const w = icon.displayWidth + 3 + label.width;
    const pop = asHud(this.add.container(Math.round(this.regulars!.tipX(x, w + 14) - w / 2), y).setDepth(47));
    const bg = this.add.graphics();
    glassPanel(bg, -6, -9, w + 13, 18, { tone: 'night', radius: 9, alpha: 1.2 });
    pop.add([bg, icon, label]);
    pop.setScale(0.3).setAlpha(0);
    this.tweens.add({ targets: pop, scale: 1, alpha: 1, duration: 200, delay: 140, ease: 'Back.easeOut', onStart: () => audio.clink() });
    this.tweens.add({ targets: icon, angle: { from: -14, to: 0 }, duration: 420, delay: 140, ease: 'Elastic.easeOut' });
    this.tweens.add({ targets: pop, y: y - 18, alpha: 0, duration: 700, delay: 1150, ease: 'Sine.easeIn', onComplete: () => pop.destroy() });
  }

  /** "Perfect!" stamp slams onto the screen with a coin burst from the guest. */
  private perfectStamp(x: number, y: number): void {
    audio.perfect();
    rumble('perfect');
    this.coinFx.explode(16, x, y);
    // `scale: 3` is the font size, so the slam tweens object scale 2 -> 1.
    const stamp = asHud(this.add.container(240, 86).setDepth(45));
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

  // ---------- smoothie station ----------
  /** Up close at the station. */
  private openStation(): void {
    if (!this.jug || this.busy() || this.ending) return;
    if (jugFull(this.jug)) { this.flash('The jug is full. Each paid plate gets a smoothie.', 'info'); return; }
    this.blender ??= new SmoothieOverlay(this, {
      picked: (id) => { state.selectedFruitId = id; },
      blended: (first, second) => {
        const jug = newJug(first);
        jug.mix = second;
        fillJug(jug);
        this.jug = jug;
        this.showJug();
      },
      closed: () => this.ui?.setBusy(false),
    });
    this.drag?.sprite.destroy();
    this.drag = null;
    this.ui?.setBusy(true);
    this.blender.show();
  }

  /** Bring the station, the 3D set and the HUD pill in line with the jug. */
  private showJug(): void {
    const jug = this.jug!;
    this.station?.show(jug);
    this.set3d?.sync();
    const full = jugFull(jug);
    const names = [jug.fruit, jug.mix].filter((f): f is NonNullable<typeof f> => !!f).map((f) => fruitById(f).name.toLowerCase());
    this.ui?.setSmoothie(full ? { icon: smoothieCup(jug.fruit, jug.mix).toDataURL(), name: `${names.join(' and ')} smoothie` } : null);
  }

  private flash(msg: string, tone: Tone, ms?: number): void { laneNote(this, msg, ms, tone); }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.ending = true;
    this.ui?.setCloseEnabled(false);
    this.blender?.close();
    this.regulars?.close();
    audio.stopLoops();
    state.unserved = this.night.hungry;
    state.cooler = this.night.leftovers();
    state.caught = [];
    goTo(this, 'NightSummary');
  }

  // ---------- loop ----------
  update(_t: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, MAX_DT);
    this.frameAt = performance.now();
    const frozen = !!this.pause?.paused;
    const live = this.live(), set3d = this.set3d?.current;
    if (set3d) set3d.setLive(live);
    else this.art?.update(frozen ? 0 : dt, live);
    if (!frozen) this.festival?.update(dt, !!set3d);
    if (!frozen) this.cat.update(deltaMs / 1000);
    if (!this.lit) return;
    if (frozen) { if (this.heldBy) this.letGo(this.heldBy); return; }
    if (this.blender?.open) { this.blender.update(dt); return; }
    if (this.regulars?.reading) return;
    this.puffs.update(dt);
    this.sash!.shut(this.setup.k);
    if (!this.serving) { this.updateBake(dt); this.updateTop(); return; }
    this.updateSteam(dt);
    this.drawBoards();
    this.updateBin();
    this.updateUi();
    // Everyone has been served: wrap up the night.
    if (this.night.done && !this.ending) {
      this.ending = true;
      this.flash('Everyone is fed. Closing up the truck...', 'good', AUTO_END_NIGHT_DELAY * 1000);
      this.time.delayedCall(AUTO_END_NIGHT_DELAY * 1000, () => this.finish());
    }
  }

  private drawBoards(): void {
    const g = this.boardG.clear();
    const dragOver = this.drag ? this.drag.seat : -1;
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      const guest = this.night.seats[i], b = this.night.boards[i];
      this.boards[i].set({
        bread: guest ? this.bread : null,
        filling: guest && b.filled ? this.fillingId(guest) : null,
        sauce: b.sauce, garnish: b.garnish,
      });
      const x = SEAT_X[i] - BOARD.w / 2;
      if (guest) g.fillStyle(SEAT_COLORS[i]).fillRect(x + 3, BOARD.y + 3, 3, 8);
      if (i === this.selected && guest) {
        g.lineStyle(1, dragOver === i ? GLASS.mint : GLASS.gold, 1).strokeRoundedRect(x - 1.5, BOARD.y - 1.5, BOARD.w + 3, BOARD.h + 3, 4);
        g.fillStyle(GLASS.gold, 0.1).fillRoundedRect(x - 1.5, BOARD.y - 1.5, BOARD.w + 3, BOARD.h + 3, 4);
      }
    }
  }

  /** Show the selected guest's filling in the cold rail, bright until it's on their roll. */
  private updateBin(): void {
    const seat = this.seat();
    const guest = seat >= 0 ? this.night.seats[seat] : null;
    const key = guest ? this.fillingId(guest) : '';
    if (key !== this.bin.key) {
      this.bin.sprite?.destroy();
      this.bin = { key, sprite: key ? fillingSprite(this, key, COLD_RAIL.x + COLD_RAIL.w / 2, COLD_RAIL.y + COLD_RAIL.h / 2).setDepth(10) : null };
    }
    const b = seat >= 0 ? this.night.boards[seat] : null;
    this.bin.sprite?.setAlpha(b && !b.filled ? 1 : 0.45);
  }

  /** A Golden Batch steams all night, on its rack and on every board. */
  private updateSteam(dt: number): void {
    if (!this.bread?.golden) return;
    this.steamAcc += dt * 5;
    for (; this.steamAcc >= 1; this.steamAcc -= 1) {
      const from = [...this.boards.filter((b, i) => this.night.seats[i] && b.root.visible).map((b) => ({ x: b.root.x, y: b.root.y - 6 })), { x: BREAD_RACK.x + BREAD_RACK.w / 2, y: BREAD_RACK.y + 2 }];
      const at = Phaser.Math.RND.pick(from);
      this.puffs.steam(at.x + Phaser.Math.Between(-13, 13), at.y, 11);
    }
  }

  private updateUi(): void {
    const ui = this.ui!, { night } = this;
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) ui.setTicket(i, this.ticketView(i));
    const seat = this.seat(), b = seat >= 0 ? night.boards[seat] : null;
    ui.setTray({
      selected: seat >= 0,
      sauce: b?.sauce ? SAUCES.indexOf(b.sauce) : -1,
      garnish: b?.garnish ? GARNISHES.indexOf(b.garnish) : -1,
      canDress: !!b, canFill: !!b && !b.filled, ready: !!b && night.ready(seat),
    });
    this.updateTop();
    ui.setCloseLabel(night.done ? 'End the night' : 'Close up');
  }

  private updateTop(): void {
    const { night } = this;
    this.ui!.setTop({
      night: state.day, rating: state.rating, earned: money(night.earnings), left: night.guestsLeft,
      streak: night.streak, streakPct: Math.round(Math.max(0, night.streak - 1) * STREAK_BONUS_PER_PLATE * 100),
    });
  }
}
