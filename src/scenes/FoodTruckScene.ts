// Night cycle, Location 2: the Coastal Food Truck. The view is from inside the kitchen, out through the serving window.
// Up to three guests wait at the window; each wants a Po'Boy with a filling, a crust, a sauce and a garnish. You bake
// rolls in a two-rack oven (the exact crust shows only with the door open), drag the filling onto the roll, dress it
// and hand it through the window. Guests wait as long as it takes and nothing on a board times out.
//
// Every rule lives in systems/FoodTruck.ts (FoodTruckNight); this scene draws and takes input. The truck is pixel art
// (ui/truck/), replaced by render3d/TruckBackdrop3D when the 3D set is up; guests, rolls, crust bars, boards and plates
// stay in Phaser. The HUD, tickets and trays are HTML (ui/dom/truckOverlay.ts).
import Phaser from 'phaser';
import { AUTO_END_NIGHT_DELAY, MAX_SEATED_CUSTOMERS, SERVE_FLY_MS, STREAK_BONUS_PER_PLATE } from '../config/cookingData';
import { fishTexture, speciesById } from '../config/fishData';
import { fruitById } from '../config/fruitStandData';
import { GLASS, PALETTE } from '../config/gameConfig';
import { CRUSTS, CRUST_THRESHOLDS, GARNISHES, GARNISH_COLORS, OVEN as BAKE, SAUCES, SAUCE_COLORS } from '../config/truckData';
import { state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { FoodTruckNight, crustOf, fillingName, type TruckGuest, type TruckPlate } from '../systems/FoodTruck';
import { recordPlate } from '../systems/JournalSystem';
import { showAwards } from '../ui/milestonePopup';
import { PauseMenu } from '../ui/PauseMenu';
import { glassPanel, goTo, money, onKey, onKeyUp, text, type UIText } from '../ui/widgets';
import { fillJug, jugFull, jugLevel, newJug, type Jug } from '../ui/cooking/juicerStand';
import { BOARD, GUEST_FEET_Y, OVEN, OVEN_GLASS, SEAT_X, SMOOTHIE_AT, type TruckLive, type TruckSetState } from '../ui/truck/layout';
import { COLD_RAIL, TruckArt } from '../ui/truck/truckArt';
import { BAND_COLORS, BOARD_KEY, PoBoyView, ROLL_KEY, SHRIMP_TEXTURE, crustOfBand, crustTint, ensureBreadTextures, fillingSprite } from '../ui/truck/poboyArt';
import { SmoothieStationArt, smoothieCup, smoothieCupTexture } from '../ui/truck/smoothieArt';
import { attachBackdrop, backdropModule, captureArt, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { TruckBackdrop3D } from '../render3d/TruckBackdrop3D';
import { TruckOverlay, hexCss, mountTruckEmptyNight, type TruckTicketView } from '../ui/dom/truckOverlay';
import { SmoothieOverlay } from '../ui/dom/smoothieOverlay';

const TRUCK_3D = backdropModule<TruckSetState>(() => import('../render3d/TruckBackdrop3D').then((m) => m.TruckBackdrop3D));

const SEAT_COLORS = [PALETTE.turquoise, PALETTE.tangerine, 0xe86a8a];
/** Where a roll sits on its rack, and the crust bar beside it while the door is open. */
const ROLL_X = OVEN_GLASS.x + 24;
const BAR = { x: OVEN_GLASS.x + 46, w: OVEN_GLASS.w - 50 };
/** The oven's steam vent, on its control strip. */
const VENT = { x: OVEN.x + OVEN.w - 16, y: OVEN.y };
const BOARD_CY = BOARD.y + BOARD.h / 2;

interface Puff { s: Phaser.GameObjects.Image; vx: number; vy: number; life: number; max: number; }

export class FoodTruckScene extends Phaser.Scene {
  /** Tonight's rules: oven, line, boards and pay. Read by the smoke test. */
  night!: FoodTruckNight;
  /** Tonight's Smoothie Station jug, null without the station. */
  jug: Jug | null = null;
  /** The window seat whose ticket is picked, or -1. */
  selected = -1;
  private seatSprites: Phaser.GameObjects.Image[] = [];
  private boards: PoBoyView[] = [];
  /** A roll is on its way from the oven to this board, so the board doesn't show it yet. */
  private landing: boolean[] = [];
  private boardG!: Phaser.GameObjects.Graphics;
  private rolls: Phaser.GameObjects.Image[] = [];
  private barG!: Phaser.GameObjects.Graphics;
  private barLabels: UIText[] = [];
  private bin: { key: string; sprite: Phaser.GameObjects.Container | null } = { key: '', sprite: null };
  private drag: { seat: number; sprite: Phaser.GameObjects.Container } | null = null;
  private puffs: Puff[] = [];
  private steamAcc = 0;
  private icons = new Map<string, string>();
  private coinFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private art: TruckArt | null = null;
  private station: SmoothieStationArt | null = null;
  /** 2D scenery, hidden while the 3D set is up. */
  private flatArt: Phaser.GameObjects.GameObject[] = [];
  private set3d: BackdropHandle<TruckSetState, TruckBackdrop3D> | null = null;
  private ui: TruckOverlay | null = null;
  private blender: SmoothieOverlay | null = null;
  private pause: PauseMenu | null = null;
  /** False on an empty night: no guests and a cold oven. */
  private lit = false;
  private ending = false;
  private finished = false;

  constructor() { super('FoodTruck'); }

  init(): void {
    this.night = new FoodTruckNight(state);
    this.jug = state.hasSmoothieStation ? newJug(fruitById(state.selectedFruitId).id) : null;
    this.selected = -1;
    this.seatSprites = [];
    this.boards = [];
    this.landing = Array(MAX_SEATED_CUSTOMERS).fill(false);
    this.rolls = [];
    this.barLabels = [];
    this.bin = { key: '', sprite: null };
    this.drag = null;
    this.puffs = [];
    this.steamAcc = 0;
    this.art = null;
    this.station = null;
    this.flatArt = [];
    this.set3d = null;
    this.ui = null;
    this.blender = null;
    this.pause = null;
    this.lit = false;
    this.ending = false;
    this.finished = false;
    state.resetNightLedger();
    state.served = [];
    state.unserved = 0;
  }

  create(): void {
    this.cameras.main.fadeIn(400, 23, 20, 28);
    audio.setAmbient('night');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => audio.stopLoops());
    ensureBreadTextures(this);
    this.art = this.scenery(() => new TruckArt(this));
    const jug = this.jug;
    if (jug) this.station = this.scenery(() => new SmoothieStationArt(this, jug));

    if (!this.night.total) {
      this.attach3d();
      mountTruckEmptyNight(this, () => this.finish());
      return;
    }
    this.lit = true;
    this.makeSeats();
    this.makeBoards();
    this.makeOven();
    this.makeBin();
    this.makeUi();
    this.coinFx = this.add.particles(0, 0, 'coin', {
      speed: { min: 60, max: 150 }, angle: { min: 220, max: 320 }, gravityY: 360, lifespan: { min: 600, max: 900 },
      rotate: { min: 0, max: 360 }, emitting: false,
    }).setDepth(40);
    this.pause = new PauseMenu(this, () => !this.ending, this.ui!.pauseHost);
    this.attach3d();
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) this.time.delayedCall(300 + i * 450, () => this.seatNext(i));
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
        lit: this.lit, doorOpen: this.night.oven.doorOpen, cat: state.catCosmetics,
        smoothie: this.jug && { fruit: this.jug.fruit, mix: this.jug.mix ?? null, level: jugLevel(this.jug) },
      }),
      on3d: (on) => showArt(this, this.flatArt, !on),
    });
  }

  /** How hot the oven window looks, 0-1. It brightens as the hottest roll bakes: a rough read through the glass, where only the open door shows the crust. */
  private glow(): number {
    if (!this.lit) return 0;
    const baking = this.night.oven.rolls.filter((c): c is number => c !== null);
    if (!baking.length) return 0.2;
    return 0.45 + 0.55 * Math.min(1, Math.max(...baking) / BAKE.maxCrust);
  }

  // ---------- setup ----------
  private makeSeats(): void {
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      this.seatSprites.push(this.add.image(SEAT_X[i], GUEST_FEET_Y, 'cust-0').setOrigin(0.5, 1).setScale(2).setDepth(2).setVisible(false));
      // The guest's click area. Their ticket sits on top of its upper part and forwards clicks here.
      const zone = this.add.zone(SEAT_X[i], 62, 150, 96).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.select(i));
    }
  }

  private makeBoards(): void {
    this.boardG = this.add.graphics().setDepth(9);
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      this.add.image(SEAT_X[i], BOARD_CY, BOARD_KEY).setDepth(9);
      const view = new PoBoyView(this, SEAT_X[i], BOARD_CY - 1);
      view.root.setDepth(10);
      this.boards.push(view);
      const zone = this.add.zone(SEAT_X[i], BOARD_CY, BOARD.w, BOARD.h).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.select(i));
    }
  }

  private makeOven(): void {
    OVEN.rackY.forEach((ry, r) => {
      this.rolls.push(this.add.image(ROLL_X, ry + 6, ROLL_KEY).setOrigin(0.5, 1).setDepth(6).setVisible(false));
      text(this, OVEN_GLASS.x + 3, ry - 1, String(r + 1), { origin: [0, 0.5], bold: true, color: 0xffe2b0, scale: 0.8, depth: 8 });
      this.barLabels.push(text(this, BAR.x + BAR.w, ry - 7, '', { origin: [1, 0], bold: true, scale: 0.75, depth: 8 }).setVisible(false));
    });
    this.barG = this.add.graphics().setDepth(8);
    const zone = this.add.zone(OVEN.x + OVEN.w / 2, OVEN.y + OVEN.h / 2, OVEN.w, OVEN.h).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.toggleDoor());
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
      bake: () => this.bake(),
      door: () => this.toggleDoor(),
      pull: (r) => this.pull(r),
      fill: () => this.fillSelected(),
      sauce: (i) => this.sauce(i),
      garnish: (i) => this.garnish(i),
      serve: () => this.serve(),
      smoothie: () => this.openStation(),
    }, { sauce: SAUCES.map((s) => hexCss(SAUCE_COLORS[s])), garnish: GARNISHES.map((g) => hexCss(GARNISH_COLORS[g])) }, !!this.jug);
    if (this.jug) {
      const { x, y, w, h } = SMOOTHIE_AT;
      this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.openStation());
      this.showJug();
    }

    onKey(this, (e) => {
      if (this.blender?.open) { this.blender.key(e.code, true); return; }
      if (e.code === 'Escape' || e.code === 'KeyP') { this.pause?.toggle(); return; }
      if (this.pause?.paused || this.ending) return;
      switch (e.code) {
        case 'KeyB': this.bake(); break;
        case 'KeyO': this.toggleDoor(); break;
        case 'Digit1': this.pull(0); break;
        case 'Digit2': this.pull(1); break;
        case 'KeyF': this.fillSelected(); break;
        case 'Enter': this.serve(); break;
        case 'KeyS': this.openStation(); break;
        case 'ArrowLeft': this.cycle(-1); break;
        case 'ArrowRight': this.cycle(1); break;
      }
    });
    onKeyUp(this, (e) => { if (this.blender?.open) this.blender.key(e.code, false); });
  }

  // ---------- guests ----------
  private seatNext(i: number): void {
    if (this.finished || !this.night.seatNext(i)) return;
    const s = this.seatSprites[i];
    s.setTexture(`cust-${Phaser.Math.Between(0, 5)}`).setVisible(true).setAlpha(0).setPosition(SEAT_X[i], GUEST_FEET_Y + 10);
    this.tweens.add({ targets: s, alpha: 1, y: GUEST_FEET_Y, duration: 300, ease: 'Back.easeOut' });
    if (this.selected < 0) this.selected = i;
  }

  /** Can the player act on the kitchen right now? */
  private busy(): boolean { return !this.lit || this.finished || !!this.pause?.paused || !!this.blender?.open; }

  private select(i: number): void {
    if (this.busy() || !this.night.seats[i]) return;
    if (this.selected !== i) audio.click();
    this.selected = i;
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
      craving: !!fish && state.isCraving(fish.tier),
      crust: o.crust, sauce: o.sauce, garnish: o.garnish,
      sauceColor: hexCss(SAUCE_COLORS[o.sauce]), garnishColor: hexCss(GARNISH_COLORS[o.garnish]),
      done: { roll: this.landing[i] ? null : b.crust, filling: b.filled, sauce: b.sauce, garnish: b.garnish },
      ready: this.night.ready(i),
      selected: i === this.selected,
    };
  }

  // ---------- oven ----------
  private bake(): void {
    if (this.busy()) return;
    if (this.night.oven.insert() < 0) { this.flash('Both racks are full. Pull a roll first.', 'info'); return; }
    audio.clank();
  }

  private toggleDoor(): void {
    if (this.busy()) return;
    const oven = this.night.oven;
    oven.doorOpen = !oven.doorOpen;
    audio.lid(oven.doorOpen);
  }

  private pull(rack: number): void {
    if (this.busy()) return;
    const oven = this.night.oven;
    const crust = oven.crustAt(rack);
    if (crust === null) { this.flash(`Rack ${rack + 1} is empty. Bake a roll first.`, 'info'); return; }
    const seat = this.seat();
    // A burnt roll can always be thrown out, even with no board free for it.
    if (crust === 'Burnt' && (seat < 0 || this.night.boards[seat].crust)) { this.night.toss(rack); this.tossed(rack); return; }
    if (seat < 0) { this.flash('Pick a ticket first', 'info'); return; }
    if (this.night.boards[seat].crust) { this.flash('That board already has a roll', 'info'); return; }
    const got = this.night.pull(rack, seat);
    if (got === null) {
      this.flash('Still doughy', 'warn');
      this.tweens.add({ targets: this.rolls[rack], x: { from: ROLL_X - 2, to: ROLL_X + 2 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => this.rolls[rack].setX(ROLL_X) });
      return;
    }
    if (got === 'Burnt') { this.tossed(rack); return; }
    // The roll hops from its rack onto the guest's board.
    audio.whoosh(0.3);
    this.landing[seat] = true;
    const fly = this.add.image(ROLL_X, OVEN.rackY[rack], ROLL_KEY).setTint(crustOfBand(got)).setDepth(36);
    const tx = SEAT_X[seat], ty = BOARD_CY - 2;
    this.tweens.addCounter({
      from: 0, to: 1, duration: 280, ease: 'Sine.easeInOut',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        fly.setPosition(Phaser.Math.Linear(ROLL_X, tx, t), Phaser.Math.Linear(OVEN.rackY[rack], ty, t) - Math.sin(t * Math.PI) * 24);
      },
      onComplete: () => { fly.destroy(); this.landing[seat] = false; audio.click(); },
    });
  }

  /** A burnt roll goes in the bin and the system has already put a fresh one in its place. */
  private tossed(rack: number): void {
    this.flash('Burnt. Tossed it, a fresh roll is in.', 'warn');
    audio.snap();
    const y = OVEN.rackY[rack];
    for (let k = 0; k < 8; k++) {
      const p = this.add.image(ROLL_X + Phaser.Math.Between(-14, 14), y, 'smoke').setTint(0x5a4a44).setAlpha(0.8).setDepth(8).setScale(0.7);
      this.puffs.push({ s: p, vx: Phaser.Math.FloatBetween(-10, 10), vy: Phaser.Math.FloatBetween(-30, -14), life: 0, max: Phaser.Math.FloatBetween(0.7, 1.1) });
    }
  }

  // ---------- building ----------
  /** Why the selected board can't take a topping yet, or -1 when it can. */
  private prepSeat(): number {
    const seat = this.seat();
    if (seat < 0) { this.flash('Pick a ticket first', 'info'); return -1; }
    if (!this.night.boards[seat].crust || this.landing[seat]) { this.flash('Pull a roll for them first', 'info'); return -1; }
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
    this.tweens.add({ targets: this.boards[seat].root, y: { from: BOARD_CY - 3, to: BOARD_CY - 1 }, duration: 160, ease: 'Bounce.easeOut' });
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
    if (!b.crust || this.landing[seat]) return 'Pull a roll for them first';
    const need = [!b.filled && 'the filling', !b.sauce && 'a sauce', !b.garnish && 'a garnish'].filter(Boolean);
    return need.length ? `Still needs ${need.join(', ').replace(/, ([^,]*)$/, ' and $1')}` : 'Out of shrimp for that order';
  }

  // ---------- serving ----------
  private serve(): void {
    if (this.busy()) return;
    const seat = this.seat();
    if (seat < 0) { this.flash('Pick a ticket first', 'info'); return; }
    if (this.landing[seat] || !this.night.ready(seat)) { this.flash(this.missing(seat), 'warn'); return; }
    const guest = this.night.seats[seat]!;
    const fly = this.boards[seat].snapshot().setDepth(35);
    const plate = this.night.serve(seat, { tightPack: state.tightPack, smoothie: !!this.jug && jugFull(this.jug) });
    if (!plate) { fly.destroy(); return; }
    const species = guest.order.filling.kind === 'fish' ? guest.order.filling.fish.species : undefined;
    const awards = recordPlate(plate.pay, plate.perfect, species);
    if (plate.smoothie > 0 && this.jug) { this.jug.poured += 1; this.showJug(); }
    this.selected = -1;
    this.cycle(1);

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
        if (plate.smoothie > 0 && this.jug) this.popTip(tx, plate.smoothie, smoothieCupTexture(this, this.jug.fruit, this.jug.mix), 106);
        showAwards(this, awards);
      },
    });
  }

  /** Rating popup over the guest once the Po'Boy lands, then they leave and the next in line steps up. */
  private ratePlate(seat: number, p: TruckPlate): void {
    const v = this.seatSprites[seat];
    const mood = p.perfect ? 'Perfect!' : p.acc >= 0.85 ? 'Great' : p.acc >= 0.6 ? 'Nice' : p.acc >= 0.35 ? 'Hmm...' : 'Yikes';
    const moodColor = p.acc >= 0.6 ? GLASS.mint : p.acc >= 0.35 ? GLASS.amber : GLASS.rose;
    const line2 = p.streakBonus > 0 ? `\nstreak +${Math.round(p.streakBonus * 100)}%` : '';
    const pop = this.add.container(v.x, 72).setDepth(30);
    const pt = text(this, 0, 0, `${mood} +${money(p.pay)}${line2}`, { origin: [0.5, 0.5], color: moodColor, align: 1, bold: true });
    const pw = pt.width + 12, ph = pt.height + 5;
    const pbg = this.add.graphics();
    glassPanel(pbg, -pw / 2, -ph / 2, pw, ph, { tone: 'night', radius: Math.min(ph / 2, 6) });
    pop.add([pbg, pt]);
    this.tweens.add({ targets: pop, y: 40, alpha: 0, duration: 1400, delay: 400, onComplete: () => pop.destroy() });
    audio.coin();
    if (p.perfect) this.perfectStamp(v.x, v.y - 30);
    this.tweens.add({
      targets: v, alpha: 0, x: v.x + 30, duration: 500, delay: 500,
      onComplete: () => { v.setVisible(false).setX(SEAT_X[seat]); this.time.delayedCall(500, () => this.seatNext(seat)); },
    });
  }

  /** A smoothie lands on the ledge beside the guest with its tip. */
  private popTip(x: number, tip: number, key: string, y: number): void {
    const icon = this.add.image(0, 0, key).setOrigin(0, 0.5);
    if (icon.height > 18) icon.setScale(18 / icon.height);
    const label = text(this, icon.displayWidth + 3, 0, `+${money(tip)}`, { origin: [0, 0.5], color: GLASS.amber, bold: true, scale: 1.2 });
    const w = icon.displayWidth + 3 + label.width;
    const pop = this.add.container(Math.round(x - w / 2), y).setDepth(47);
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
    this.coinFx.explode(16, x, y);
    // `scale: 3` is the font size, so the slam tweens object scale 2 -> 1.
    const stamp = this.add.container(240, 86).setDepth(45);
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
  /** Up close at the station. The oven waits, like the grill waits for the juicer. */
  private openStation(): void {
    if (!this.jug || this.busy() || this.ending) return;
    if (jugFull(this.jug)) { this.flash('The jug is full. Every paid plate goes out with a smoothie.', 'info'); return; }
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

  private flash(msg: string, tone: 'warn' | 'info' | 'good', ms?: number): void {
    this.ui?.flash(msg, tone, ms);
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.ending = true;
    this.ui?.setCloseEnabled(false);
    this.blender?.close();
    audio.stopLoops();
    const { seats, boards, queue } = this.night;
    state.unserved = queue.length + seats.filter(Boolean).length;
    // Fish that never went on a roll stay raw in the cooler for the Harbor's Special Orders board.
    const waiting = seats.filter((g, i): g is TruckGuest => !!g && !boards[i].filled);
    state.cooler = [...waiting, ...queue].flatMap((g) => (g.order.filling.kind === 'fish' ? [g.order.filling.fish] : []));
    state.caught = [];
    goTo(this, 'NightSummary');
  }

  // ---------- loop ----------
  update(_t: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 0.05);
    const frozen = !!this.pause?.paused;
    const doorOpen = this.night.oven.doorOpen;
    const glow = this.glow();
    const set3d = this.set3d?.current;
    if (set3d) {
      const live: TruckLive = { doorOpen, glow, guests: this.seatSprites.map((s) => (s.visible ? s.alpha : 0)) };
      set3d.setLive(live);
    } else this.art?.update(frozen ? 0 : dt, { open: doorOpen, glow });
    if (!this.lit || frozen) return;
    if (this.blender?.open) { this.blender.update(dt); return; } // the oven waits while you blend
    this.night.update(dt);
    this.updateSteam(dt);
    this.drawOven();
    this.drawBoards();
    this.updateBin();
    this.updateUi();
    // Everyone has been served: wrap up the night.
    if (this.night.done && !this.ending) {
      this.ending = true;
      this.flash('Everyone is fed. Closing up the truck...', 'good', 0);
      this.time.delayedCall(AUTO_END_NIGHT_DELAY * 1000, () => this.finish());
    }
  }

  /** Rolls on the racks, and the exact crust bar for each while the door is open. */
  private drawOven(): void {
    const oven = this.night.oven, open = oven.doorOpen;
    const g = this.barG.clear();
    oven.rolls.forEach((c, r) => {
      const img = this.rolls[r], label = this.barLabels[r];
      img.setVisible(c !== null);
      label.setVisible(open && c !== null);
      if (c === null) return;
      // Behind the smoked glass a roll is only a shape.
      if (open) img.setTint(crustTint(c)).setAlpha(1);
      else img.setTint(0x2a140c).setAlpha(0.85);
      if (!open) return;
      const y = OVEN.rackY[r] + 1;
      g.fillStyle(GLASS.navy, 0.9).fillRoundedRect(BAR.x - 2, y - 2, BAR.w + 4, 8, 3);
      CRUSTS.forEach((band, k) => {
        const a = CRUST_THRESHOLDS[band] / BAKE.maxCrust;
        const b = k + 1 < CRUSTS.length ? CRUST_THRESHOLDS[CRUSTS[k + 1]] / BAKE.maxCrust : 1;
        g.fillStyle(BAND_COLORS[band]).fillRect(Math.round(BAR.x + a * BAR.w), y, Math.ceil((b - a) * BAR.w), 4);
        if (k > 0) g.fillStyle(GLASS.navy).fillRect(Math.round(BAR.x + a * BAR.w), y, 0.5, 4);
      });
      g.fillStyle(0xffffff, 0.35).fillRect(BAR.x, y, BAR.w, 1);
      const mx = Math.round(BAR.x + (c / BAKE.maxCrust) * BAR.w);
      g.fillStyle(GLASS.navy).fillRoundedRect(mx - 2, y - 3.5, 4, 11, 2);
      g.fillStyle(0xffffff).fillRoundedRect(mx - 1, y - 2.5, 2, 9, 1);
      const band = crustOf(c);
      label.setText(band).setTint(band === 'Burnt' ? GLASS.rose : band === 'Doughy' ? 0xf4ecd8 : BAND_COLORS[band]);
    });
  }

  private drawBoards(): void {
    const g = this.boardG.clear();
    const dragOver = this.drag ? this.drag.seat : -1;
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      const guest = this.night.seats[i], b = this.night.boards[i];
      this.boards[i].set({
        crust: guest && !this.landing[i] ? b.crust : null,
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

  /** Show the selected guest's filling in the cold rail, bright when their roll is ready for it. */
  private updateBin(): void {
    const seat = this.seat();
    const guest = seat >= 0 ? this.night.seats[seat] : null;
    const key = guest ? this.fillingId(guest) : '';
    if (key !== this.bin.key) {
      this.bin.sprite?.destroy();
      this.bin = { key, sprite: key ? fillingSprite(this, key, COLD_RAIL.x + COLD_RAIL.w / 2, COLD_RAIL.y + COLD_RAIL.h / 2).setDepth(10) : null };
    }
    const b = seat >= 0 ? this.night.boards[seat] : null;
    this.bin.sprite?.setAlpha(b && b.crust && !b.filled ? 1 : 0.45);
  }

  /** Steam from the vent with the door shut, billowing out of the cavity with it open. More as the crust builds. */
  private updateSteam(dt: number): void {
    const oven = this.night.oven;
    const baking = oven.rolls.filter((c): c is number => c !== null);
    if (baking.length) {
      this.steamAcc += dt * ((oven.doorOpen ? 8 : 1.5) + (Math.max(...baking) / BAKE.maxCrust) * 6);
      for (; this.steamAcc >= 1; this.steamAcc -= 1) {
        const x = oven.doorOpen ? OVEN_GLASS.x + Phaser.Math.Between(4, OVEN_GLASS.w - 4) : VENT.x + Phaser.Math.Between(-3, 3);
        const y = oven.doorOpen ? OVEN_GLASS.y : VENT.y;
        const s = this.add.image(x, y, 'smoke').setTint(0xf4f0ea).setAlpha(0.5).setDepth(8).setScale(0.5);
        this.puffs.push({ s, vx: Phaser.Math.FloatBetween(-6, 6), vy: Phaser.Math.FloatBetween(-24, -12), life: 0, max: Phaser.Math.FloatBetween(0.8, 1.4) });
      }
    }
    this.puffs = this.puffs.filter((p) => {
      p.life += dt;
      const k = p.life / p.max;
      if (k >= 1) { p.s.destroy(); return false; }
      p.s.setPosition(p.s.x + p.vx * dt, p.s.y + p.vy * dt).setAlpha(0.5 * (1 - k)).setScale(0.5 + k * 0.9);
      return true;
    });
  }

  private updateUi(): void {
    const ui = this.ui!, night = this.night, oven = night.oven;
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) ui.setTicket(i, this.ticketView(i));
    ui.setOven({ doorOpen: oven.doorOpen, racks: oven.rolls.map((c) => c !== null), full: !oven.rolls.includes(null) });
    const seat = this.seat(), b = seat >= 0 ? night.boards[seat] : null;
    const rolled = !!b?.crust && !this.landing[seat];
    ui.setTray({
      selected: seat >= 0,
      sauce: b?.sauce ? SAUCES.indexOf(b.sauce) : -1,
      garnish: b?.garnish ? GARNISHES.indexOf(b.garnish) : -1,
      canDress: rolled, canFill: rolled && !b!.filled, ready: rolled && night.ready(seat),
    });
    ui.setTop({
      night: state.day, rating: state.rating, earned: money(night.earnings), left: night.total - state.served.length,
      streak: night.streak, streakPct: Math.round(Math.max(0, night.streak - 1) * STREAK_BONUS_PER_PLATE * 100),
    });
    ui.setCloseLabel(night.done ? 'End the night' : 'Close up');
  }
}
