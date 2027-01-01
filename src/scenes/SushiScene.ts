// Night cycle, Location 3: the Pier Sunset Restaurant. The view is the chef's, across the counter to a sunset sea. Up to
// three guests sit at a time, each ordering a fish in a style, a cut and a finish. Slice the fillet along its guide lines,
// tap the parts in order, brush on the finish and serve. With the Full Bar some guests want a drink too, made up close in
// ui/dom/barOverlay.ts. Guests wait as long as it takes and nothing on the counter times out.
//
// Every rule lives in systems/SushiCounter.ts and systems/Bar.ts (SushiNight); this scene draws and takes input. The room
// is pixel art (ui/sushi/), replaced by render3d/SushiBackdrop3D when the 3D set is up; guests, the fillet, the knife and
// the plates stay in Phaser. The HUD, order tags and tray are HTML (ui/dom/sushiOverlay.ts).
import Phaser from 'phaser';
import { AUTO_END_NIGHT_DELAY, MAX_SEATED_CUSTOMERS, SERVE_FLY_MS, STREAK_BONUS_PER_PLATE } from '../config/cookingData';
import { fishTexture, speciesById } from '../config/fishData';
import { GLASS, RENDER_ZOOM } from '../config/gameConfig';
import { CUT_DEFS, FILLET, FINISH_COLORS, FINISHES, KNIFE, KNIFE_STICK, SLICE, SMALL_PLATE, STYLE_PARTS, type Finish, type SushiPart, type SushiStyle } from '../config/sushiData';
import type { ActionId, StepId } from '../config/controlsData';
import { state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { drinkById, type DrinkOrder } from '../systems/Bar';
import { recordPlate } from '../systems/JournalSystem';
import { legendMounts, type LegendMount } from '../systems/LegendWall';
import { wallOf } from '../systems/Regulars';
import { SushiNight, guideLines, orderText, slashFrom, slashX, type Point, type ServedSushi, type Slash, type SushiOrder } from '../systems/SushiCounter';
import { FESTIVAL_HINT, festivalNight, platterView, type FestivalNight } from '../ui/festival/festivalNight';
import { showAwards } from '../ui/milestonePopup';
import { device, onAction, padStick, rumble, setSteps, type ActionEvent } from '../ui/actions';
import { PauseMenu } from '../ui/PauseMenu';
import { asHud } from '../ui/hud';
import { GuestList } from '../ui/people/guests';
import { guestTexture, RegularNight, WallView } from '../ui/regulars/regularNight';
import { WALL_AT } from '../ui/regulars/wallArt';
import { glassPanel, goTo, money, text, type TextOpts } from '../ui/widgets';
import { drinkIcon } from '../ui/sushi/barArt';
import { SushiCounterArt } from '../ui/sushi/counterArt';
import { BAR_AT, BOARD, GUEST_FEET_Y, HUD_Y, PLATE, SEAT_X, SHELF, type SushiLive, type SushiSetState } from '../ui/sushi/layout';
import { FilletView, KnifeView, PlateView, partIcon } from '../ui/sushi/plateArt';
import { attachBackdrop, backdropModule, captureArt, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { SushiBackdrop3D } from '../render3d/SushiBackdrop3D';
import { BarOverlay } from '../ui/dom/barOverlay';
import { NightCat, pawTexture } from '../ui/cat/nightCat';
import { SushiOverlay, mountSushiEmptyNight, type SushiTicketView, type SushiTrayView, type TagFact } from '../ui/dom/sushiOverlay';
import { TrophyWallOverlay } from '../ui/dom/trophyWallOverlay';
import { hushNote, laneNote, type Tone } from '../ui/dom/toastLane';

const SUSHI_3D = backdropModule<SushiSetState>(() => import('../render3d/SushiBackdrop3D').then((m) => m.SushiBackdrop3D));

/** The longest frame the night advances by, in seconds. */
const MAX_DT = 0.05;
/** How far outside the board a knife stroke may start, in world px. */
const REACH = 14;
/** Seconds the knife's trail lingers after a stroke. */
const TRAIL_FADE = 0.35;
const FILLET_MID = FILLET.y + FILLET.h / 2;
/** Where a finished drink stands, from the middle of its guest's plate. */
const DRINK_DX = 46;

const hexCss = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
/** Text in `color` itself: without WebGL, text()'s tint is ignored and would leave it white. */
const inked = (scene: Phaser.Scene, x: number, y: number, str: string, o: TextOpts & { color: number }) => text(scene, x, y, str, o).clearTint().setColor(hexCss(o.color));

const PART_HINT: Record<SushiPart, string> = {
  Nori: 'The nori goes on next', Rice: 'The rice goes on next', Wasabi: 'The wasabi goes on next',
  Ice: 'The ice goes on next', Fish: 'The fish goes on next', Roll: 'Everything is in, so roll it up',
};

export class SushiScene extends Phaser.Scene {
  /** Tonight's rules: guests, plates, drinks and pay. Read by the smoke test. */
  night!: SushiNight;
  /** The stool whose order is picked, or -1. */
  selected = -1;
  /** The Full Bar up close, once it has been opened. */
  bar: BarOverlay | null = null;
  private guests: Phaser.GameObjects.Image[] = [];
  private faces = new GuestList();
  private plates: PlateView[] = [];
  private drinkImgs: Phaser.GameObjects.Image[] = [];
  private marker!: Phaser.GameObjects.Graphics;
  private fillet!: FilletView;
  private knife!: KnifeView;
  private trailG!: Phaser.GameObjects.Graphics;
  /** The stroke being drawn, and whose pointer draws it. */
  private stroke: { id: number; points: Point[] } | null = null;
  private trail: { points: Point[]; fade: number } = { points: [], fade: 0 };
  /** The mouse over the board, or null while the arrows have the knife. */
  private hover: Point | null = null;
  private aim: Slash = { at: 0, tilt: 0 };
  /** The knife's keys held, with the seconds each has been down. */
  private held = new Map<ActionId, number>();
  /** The gamepad's player is at the picked plate, slicing or building, and not choosing among the guests. */
  private atPlate = false;
  private icons = new Map<string, string>();
  private coinFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private art: SushiCounterArt | null = null;
  /** 2D scenery, hidden while the 3D set is up. */
  private flatArt: Phaser.GameObjects.GameObject[] = [];
  private set3d: BackdropHandle<SushiSetState, SushiBackdrop3D> | null = null;
  private festival: FestivalNight | null = null;
  private ui: SushiOverlay | null = null;
  private pause: PauseMenu | null = null;
  private mounts: (LegendMount | null)[] = [];
  private trophies: TrophyWallOverlay | null = null;
  private wall!: WallView;
  private regulars: RegularNight | null = null;
  /** Where the last plate landed. */
  private tipX = 0;
  /** Tonight's service so far, eased so the sun never jumps. */
  private dusk = 0;
  /** False on an empty night. */
  private lit = false;
  private ending = false;
  private finished = false;
  private cat!: NightCat;

  constructor() { super('Sushi'); }

  init(): void {
    this.night = new SushiNight(state);
    this.selected = -1;
    this.bar = null;
    this.guests = [];
    this.plates = [];
    this.drinkImgs = [];
    this.stroke = null;
    this.trail = { points: [], fade: 0 };
    this.hover = null;
    this.aim = { at: FILLET.x + FILLET.w / 2, tilt: 0 };
    this.held.clear();
    this.atPlate = false;
    this.icons.clear();
    this.art = null;
    this.flatArt = [];
    this.festival = null;
    this.set3d = null;
    this.ui = null;
    this.pause = null;
    this.mounts = legendMounts(state.legendRecords);
    this.trophies = null;
    this.regulars = null;
    this.dusk = 0;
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
    this.art = this.scenery(() => new SushiCounterArt(this, { fullBar: state.hasFullBar, truck: state.truckLook, trophies: this.mounts }));
    this.wall = this.scenery(() => new WallView(this, 'sushi'));
    this.festival = festivalNight(this, 'sushi', state.day, (build) => this.scenery(build));

    if (!this.night.total) {
      this.makeCat();
      this.attach3d();
      setSteps(this, () => (this.finished ? null : 'night.closed'));
      const closed = mountSushiEmptyNight(this, () => this.finish()), button = closed.querySelector('button')!;
      this.trophies = new TrophyWallOverlay(this, this.mounts, {
        canOpen: () => !this.busy(),
        shown: (on) => { closed.classList.toggle('is-busy', on); closed.toggleAttribute('inert', on); if (!on) button.focus({ preventScroll: true }); },
      });
      return;
    }
    this.lit = true;
    this.makeSeats();
    this.makeCat();
    this.makeBoard();
    this.makeUi();
    this.coinFx = this.add.particles(0, 0, 'coin', {
      speed: { min: 60, max: 150 }, angle: { min: 220, max: 320 }, gravityY: 360, lifespan: { min: 600, max: 900 },
      rotate: { min: 0, max: 360 }, emitting: false,
    }).setDepth(40);
    this.pause = new PauseMenu(this, () => !this.ending, this.ui!.pauseHost);
    this.attach3d();
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) this.time.delayedCall(300 + i * 160, () => this.seatNext(i));
    if (this.night.queue.some((g) => g.platter)) this.flash(FESTIVAL_HINT, 'info', 4500);
  }

  /** Build 2D art that the 3D set replaces. */
  private scenery<T>(build: () => T): T {
    const { result, objects } = captureArt(this, build);
    this.flatArt.push(...objects);
    return result;
  }

  private attach3d(): void {
    this.set3d = attachBackdrop<SushiSetState, SushiBackdrop3D>(this, {
      module: SUSHI_3D,
      state: () => ({ live: this.live(), cat: this.cat.stage, fullBar: state.hasFullBar, truck: state.truckLook, festival: this.festival?.dress ?? null, wall: wallOf(state), trophies: this.mounts }),
      on3d: (on) => { this.cat.set3d(on); showArt(this, this.flatArt, !on); },
    });
  }

  private live(): SushiLive { return { dusk: this.dusk }; }

  // ---------- setup ----------
  private makeSeats(): void {
    this.marker = asHud(this.add.graphics().setDepth(9));
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      this.guests.push(this.add.image(SEAT_X[i], GUEST_FEET_Y, '__DEFAULT').setOrigin(0.5, 1).setDepth(2).setVisible(false));
      const plate = new PlateView(this, SEAT_X[i], PLATE.y);
      plate.root.setDepth(10);
      this.plates.push(plate);
      this.drinkImgs.push(this.add.image(SEAT_X[i] + DRINK_DX, PLATE.y + PLATE.h / 2 - 2, '__DEFAULT').setOrigin(0.5, 1).setDepth(10).setVisible(false));
      // The guest and their plate. The order tag above forwards its clicks here.
      this.add.zone(SEAT_X[i], 110, 130, 62).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.select(i));
    }
  }

  /** For the smoke run, and the console. */
  get catPlay() { return this.cat.play; }

  /** The cat has the shelf between the second and third plate. */
  private makeCat(): void {
    this.cat = new NightCat(this, {
      floor: SHELF.y + 6, depth: 4,
      food: () => SEAT_X.map((x) => ({ x: x - PLATE.w / 2, y: PLATE.y - PLATE.h / 2, w: PLATE.w, h: PLATE.h })),
      live: () => this.lit && !this.busy() && !this.stroke && !this.regulars?.reading,
    });
  }

  private makeBoard(): void {
    this.fillet = new FilletView(this);
    this.fillet.root.setDepth(12);
    this.trailG = asHud(this.add.graphics().setDepth(13));
    this.knife = new KnifeView(this);
    this.knife.root.setDepth(14);

    // Strokes read the browser's own pointer events: they carry every sample between two frames, and capturing the pointer
    // keeps the stroke going, and ending, over the HUD and outside the window.
    const { canvas } = this.game;
    const world = (e: PointerEvent): Point => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * canvas.width / RENDER_ZOOM, y: ((e.clientY - r.top) / r.height) * canvas.height / RENDER_ZOOM };
    };
    const near = (p: Point) => p.x > BOARD.x - REACH && p.x < BOARD.x + BOARD.w + REACH && p.y > BOARD.y - REACH && p.y < HUD_Y;
    const w = WALL_AT.sushi, onWall = (p: Point) => wallOf(state).length > 0 && p.x >= w.x && p.x <= w.x + w.w && p.y >= w.y && p.y <= w.y + w.h;
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || this.stroke || this.busy()) return;
      const p = world(e);
      if (!near(p) || onWall(p) || this.night.step(this.selected) !== 'slice') return;
      canvas.setPointerCapture(e.pointerId);
      this.held.clear();
      this.stroke = { id: e.pointerId, points: [p] };
    };
    const move = (e: PointerEvent) => {
      const p = world(e);
      if (this.stroke) {
        if (e.pointerId !== this.stroke.id) return;
        const samples = e.getCoalescedEvents();
        this.stroke.points.push(...(samples.length ? samples.map(world) : [p]));
      }
      this.hover = this.stroke || (e.pointerType === 'mouse' && near(p)) ? p : null;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== this.stroke?.id) return;
      const points = [...this.stroke.points, world(e)];
      this.stroke = null;
      if (e.pointerType !== 'mouse') this.hover = null;
      this.trail = { points, fade: TRAIL_FADE };
      this.cut(slashFrom(points));
    };
    const drop = () => { this.stroke = null; this.hover = null; };
    const blur = () => { drop(); this.held.clear(); };
    const leave = () => { if (!this.stroke) this.hover = null; };
    const lost = (e: PointerEvent) => { if (e.pointerId === this.stroke?.id) drop(); };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('pointercancel', lost);
    canvas.addEventListener('lostpointercapture', lost);
    window.addEventListener('blur', blur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('pointercancel', lost);
      canvas.removeEventListener('lostpointercapture', lost);
      window.removeEventListener('blur', blur);
    });
  }

  private makeUi(): void {
    this.ui = new SushiOverlay(this, {
      closeUp: () => this.finish(),
      ticket: (i) => this.select(i),
      dish: (seat, i) => this.pickDish(seat, i),
      wipe: () => this.wipe(),
      style: (s) => this.style(s),
      part: (p) => this.part(p),
      finish: (f) => this.brush(f),
      drink: () => this.openBar(),
      serve: () => this.serve(),
    }, (p, species) => this.partSrc(p, species));
    this.trophies = new TrophyWallOverlay(this, this.mounts, {
      canOpen: () => !this.busy() && !this.stroke,
      shown: (on) => { this.ui!.setBusy(on); this.held.clear(); this.hover = null; },
    });
    this.cat.mountButtons(this.ui.catHost);
    if (state.hasFullBar) {
      this.add.zone(BAR_AT.x + BAR_AT.w / 2, BAR_AT.y + BAR_AT.h / 2, BAR_AT.w, BAR_AT.h).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.openBar());
    }

    this.regulars = new RegularNight(this, 'sushi', this.wall, {
      free: () => !this.busy() && !this.ending && !this.stroke,
      opened: () => this.held.clear(),
      closed: () => {},
      hung: () => this.set3d?.sync(),
      popTip: (tip, key) => this.popTip(this.tipX, tip, key, 104),
    });

    setSteps(this, () => this.controls());
    onAction(this, (e) => this.act(e));
  }

  /**
   * Which controls are live. The keyboard and mouse have the whole counter at hand, so only the plate decides. The gamepad picks a
   * guest first, then goes to their plate.
   */
  private controls(): StepId | null {
    if (this.finished) return null;
    if (this.bar?.open) return 'sushi.bar';
    if (this.seat() < 0 || this.choosing()) return 'sushi.counter';
    return this.night.step(this.selected) === 'slice' ? 'sushi.slice' : 'sushi.build';
  }

  /** The gamepad is among the guests. A small plate has nothing to make, so it never leaves them. */
  private choosing(): boolean { return device.now === 'pad' && (!this.atPlate || !this.sushi(this.seat())); }

  private act(e: ActionEvent): void {
    if (this.bar?.open) { this.bar.act(e); return; }
    if (!e.down) { this.held.delete(e.id); return; }
    if (e.id === 'pause') { this.pause?.toggle(); return; }
    if (e.id === 'closeUp') { if (!this.busy()) this.finish(); return; }
    if (this.busy() || this.ending) return;
    const pad = e.device === 'pad', focused = pad ? null : this.ui!.focused ?? this.trophies!.focused;
    switch (e.id) {
      case 'seat': this.select(e.index); break;
      case 'guestPrev': this.nextGuest(-1); break;
      case 'guestNext': this.nextGuest(1); break;
      case 'left': case 'right': case 'tiltUp': case 'tiltDown': e.prevent(); this.arrow(e.id); break;
      case 'partPrev': case 'partNext': {
        const dir = e.id === 'partPrev' ? -1 : 1;
        e.prevent();
        if (pad) this.ui!.moveChoice(dir); else this.ui!.moveFocus(dir);
        break;
      }
      // A button with the focus takes Space and Enter for itself. Space never reaches it, so it is pressed here.
      case 'start': if (pad) this.startPlate(); else focused?.click(); break;
      case 'cut': if (focused) focused.click(); else this.chop(); break;
      case 'part': (pad ? this.ui!.focused : focused)?.click(); break;
      case 'serve': if (!focused) this.serve(); break;
      case 'finishPrev': this.nextFinish(-1); break;
      case 'finishNext': this.nextFinish(1); break;
      case 'done': case 'back': this.leavePlate(); break;
      case 'nextDish': this.nextDish(); break;
      case 'wipe': this.wipe(); break;
      case 'bar': this.openBar(); break;
      case 'trophies': this.trophies!.view(); break;
    }
  }

  // ---------- guests ----------
  /** A cheerful little jump. */
  private hop(s: Phaser.GameObjects.Image): void {
    if (s.visible && !this.tweens.isTweening(s)) this.tweens.add({ targets: s, y: GUEST_FEET_Y - 5, duration: 110, yoyo: true, ease: 'Quad.easeOut' });
  }

  private seatNext(i: number): void {
    const guest = this.finished ? null : this.night.seatNext(i);
    if (!guest) return;
    this.regulars!.arrived(i, guest.regular);
    const s = this.guests[i].setTexture(guestTexture(this, guest.regular, this.faces.next())).setVisible(true).setAlpha(0).setPosition(SEAT_X[i], GUEST_FEET_Y + 10);
    this.tweens.add({ targets: s, alpha: 1, y: GUEST_FEET_Y, duration: 300, ease: 'Back.easeOut' });
    if (this.selected < 0) this.pick(i);
  }

  /** Is the counter out of the player's hands right now? */
  private busy(): boolean { return this.finished || !!this.pause?.paused || !!this.bar?.open || !!this.regulars?.reading || !!this.trophies?.open; }

  private select(i: number): void {
    if (this.busy() || this.stroke || !this.night.seats[i] || i === this.selected) return;
    audio.click();
    this.pick(i);
    this.hop(this.guests[i]);
  }

  /** Work on dish i of a platter. */
  private pickDish(seat: number, i: number): void {
    if (this.busy() || this.stroke || !this.night.seats[seat]) return;
    if (this.selected !== seat) this.select(seat);
    if (this.night.pickDish(seat, i)) { audio.click(); this.pick(seat); }
  }

  /** Q walks through the dishes still to make on the picked platter. */
  private nextDish(): void {
    const seat = this.seat(), p = seat < 0 ? null : this.night.seats[seat]!.platter;
    if (!p) return;
    const n = p.dishes.length, next = Array.from({ length: n }, (_, k) => (p.current + 1 + k) % n).find((i) => p.dishes[i].acc === null);
    if (next !== undefined) this.pickDish(seat, next);
  }

  /** With a gamepad: the guest beside the picked one, where each dish still to make on a platter counts as one. */
  private nextGuest(dir: number): void {
    const stops = this.night.seats.flatMap((g, seat): { seat: number; dish: number }[] => (!g ? [] : g.platter
      ? g.platter.dishes.flatMap((d, dish) => (d.acc === null ? [{ seat, dish }] : [])) : [{ seat, dish: -1 }]));
    if (!stops.length) return;
    const on = this.seat(), dish = on < 0 ? -1 : this.night.seats[on]!.platter?.current ?? -1;
    const at = stops.findIndex((s) => s.seat === on && s.dish === dish), to = stops[at < 0 ? 0 : (at + dir + stops.length) % stops.length];
    if (to.dish < 0) this.select(to.seat); else this.pickDish(to.seat, to.dish);
  }

  /** With a gamepad: from the guests to the picked one's plate. */
  private startPlate(): void {
    const seat = this.seat();
    if (seat < 0) return;
    if (!this.sushi(seat)) { this.flash(this.night.ready(seat) ? 'Small fish go out as they are' : this.missing(seat), 'info'); return; }
    audio.click();
    this.hover = null;
    // The right stick is about to turn the knife, so it can't keep the laser dot too.
    this.ui!.catHost.querySelector<HTMLButtonElement>('[aria-label="Laser pointer"][aria-pressed="true"]')?.click();
    this.atPlate = true;
  }

  private leavePlate(): void {
    if (this.stroke) return;
    audio.click();
    this.held.clear();
    this.atPlate = false;
  }

  /** Work on seat i, with the keyboard's knife back in the middle. */
  private pick(i: number): void {
    this.selected = i;
    this.atPlate = false;
    this.aim = { at: FILLET.x + FILLET.w / 2, tilt: 0 };
    this.held.clear();
  }

  /** The seat being worked on, or -1 with nobody at the counter. */
  private seat(): number { return this.selected >= 0 && this.night.seats[this.selected] ? this.selected : -1; }

  private sushi(seat: number): SushiOrder | null {
    const o = this.night.seats[seat]?.order;
    return o?.kind === 'sushi' ? o : null;
  }

  /** The parts laid on a seat's plate so far. */
  private laid(seat: number): SushiPart[] {
    const p = this.night.plates[seat];
    return p.style ? STYLE_PARTS[p.style].slice(0, p.parts) : [];
  }

  // ---------- slicing ----------
  private arrow(id: ActionId): void {
    if (this.stroke) return;
    this.hover = null;
    this.held.set(id, 0);
    this.step(id, KNIFE.stepPx, KNIFE.stepDeg);
  }

  /** Move the knife the way one key points. */
  private step(id: ActionId, px: number, deg: number): void {
    this.nudge(id === 'left' ? -px : id === 'right' ? px : 0, id === 'tiltUp' ? deg : id === 'tiltDown' ? -deg : 0);
  }

  private nudge(px: number, deg: number): void {
    const { aim } = this;
    aim.at = Phaser.Math.Clamp(aim.at + px, FILLET.x, FILLET.x + FILLET.w);
    aim.tilt = Phaser.Math.Clamp(aim.tilt + deg, -KNIFE.maxTilt, KNIFE.maxTilt);
  }

  private chop(): void {
    if (this.stroke || this.night.step(this.selected) !== 'slice') return;
    this.hover = null;
    this.knife.aim(this.aim, FILLET_MID);
    this.knife.chop();
    // A copy: the slice keeps the line it was cut on while the knife moves away.
    if (this.cut({ ...this.aim }) && this.night.step(this.selected) === 'build') { this.updateUi(); this.toNext(); }
  }

  private cut(slash: Slash | null): boolean {
    if (this.busy()) return false;
    const got = this.night.cut(this.selected, slash);
    if (!got) {
      const missed = !slash || slash.at < FILLET.x || slash.at > FILLET.x + FILLET.w;
      this.flash(missed ? 'Draw the knife right across the fillet' : 'Already cut there', 'info');
      return false;
    }
    audio.chop();
    hushNote(this);
    const { score } = got.slice;
    const [word, color] = score >= SLICE.perfect ? ['Clean cut', GLASS.gold] as const : score >= 0.8 ? ['Good', GLASS.mint] as const
      : score >= 0.5 ? ['A bit off', GLASS.amber] as const : ['Off the line', GLASS.rose] as const;
    const pop = inked(this, Phaser.Math.Clamp(got.slice.at, FILLET.x + 18, FILLET.x + FILLET.w - 18), FILLET.y - 10, word, { color, bold: true, origin: [0.5, 0.5], depth: 30, shadow: true });
    this.tweens.add({ targets: pop, y: pop.y - 9, duration: 700, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: pop, alpha: 0, duration: 250, delay: 550, onComplete: () => pop.destroy() });
    return true;
  }

  /** The sticks move and turn the knife while they are pushed. */
  private stickKnife(dt: number): void {
    if (this.stroke) return;
    const x = padStick(this, 'L').x, turn = padStick(this, 'R').x;
    if (!x && !turn) return;
    this.hover = null;
    this.nudge(x * Math.abs(x) * KNIFE_STICK.pxPerSec * dt, turn * Math.abs(turn) * KNIFE_STICK.degPerSec * dt);
  }

  private wipe(): void {
    if (this.busy() || this.stroke) return;
    const seat = this.seat();
    if (seat < 0 || !this.sushi(seat)) return;
    if (!this.night.canWipe(seat)) {
      const p = this.night.plates[seat];
      this.flash(p.wiped ? 'That plate already had its fresh fillet' : this.laid(seat).includes('Fish') ? 'The fish is already on the plate' : 'Nothing has been cut yet', 'info');
      return;
    }
    this.night.wipe(seat);
    audio.whoosh(0.3);
    this.tweens.add({ targets: this.fillet.root, alpha: { from: 0, to: 1 }, duration: 260 });
  }

  // ---------- building ----------
  private style(s: SushiStyle): void {
    if (this.busy() || !this.night.setStyle(this.selected, s)) return;
    audio.click();
    this.handOn();
  }

  private part(p: SushiPart): void {
    if (this.busy()) return;
    const seat = this.seat();
    if (seat < 0 || this.night.step(seat) !== 'build') return;
    const { style, parts } = this.night.plates[seat];
    if (!style) { this.flash('Pick a style first', 'info'); return; }
    if (!this.night.addPart(seat, p)) {
      audio.squish(0.2);
      this.ui!.shakePart(p);
      const next = STYLE_PARTS[style][parts];
      this.flash(parts ? PART_HINT[next] : `${style} starts with ${next.toLowerCase()}`, 'info');
      return;
    }
    if (p === 'Ice') audio.clink();
    else if (p === 'Fish') audio.slice();
    else if (p === 'Roll') audio.whoosh(0.2);
    else audio.squish(0.5);
    this.bump(seat);
    if (this.night.step(seat) !== 'build') this.handOn();
  }

  private brush(f: Finish): void {
    if (this.busy() || !this.night.setFinish(this.selected, f)) return;
    if (f === 'Plain') audio.click(); else audio.drizzle();
    this.bump(this.selected);
    this.handOn();
  }

  /** The gamepad's shoulder buttons walk through the finishes, brushing each one on. */
  private nextFinish(dir: number): void {
    const seat = this.seat();
    if (this.busy() || seat < 0) return;
    if (this.night.step(seat) === 'build') { this.flash(this.missing(seat), 'info'); return; }
    const { finish } = this.night.plates[seat], n = FINISHES.length, at = finish ? FINISHES.indexOf(finish) : dir > 0 ? -1 : n;
    this.brush(FINISHES[(at + dir + n) % n]);
  }

  /** The plate settles on the shelf. */
  private bump(seat: number): void {
    const { root } = this.plates[seat];
    this.tweens.killTweensOf(root);
    this.tweens.add({ targets: root, y: { from: PLATE.y - 3, to: PLATE.y }, duration: 160, ease: 'Bounce.easeOut' });
  }

  /** Without the mouse, move on to the next thing to press. */
  private handOn(): void {
    if (!this.ui!.focused) return;
    this.updateUi();
    this.toNext();
  }

  /** The keyboard's focus also goes to Serve and the drink. The gamepad has buttons for those. */
  private toNext(): void { if (device.now === 'pad') this.ui!.focusChoice(true); else this.ui!.focusNext(); }

  /** While building, the gamepad's ring is always on something to add, and nowhere else is there a ring. */
  private keepRing(): void {
    if (device.now !== 'pad' || this.busy()) return;
    if (this.controls() === 'sushi.build') this.ui!.focusChoice(); else this.ui!.focused?.blur();
  }

  // ---------- the bar ----------
  private openBar(): void {
    if (this.busy() || this.ending || this.stroke) return;
    const seat = this.seat(), mix = seat < 0 ? null : this.night.drinks[seat];
    if (!mix || mix.done) {
      if (state.hasFullBar && seat >= 0) this.flash(mix ? 'That drink is ready' : 'This guest only wants the food', 'info');
      return;
    }
    this.bar ??= new BarOverlay(this, { closed: () => this.barClosed() });
    this.ui!.focused?.blur();
    this.held.clear();
    this.hover = null;
    this.ui!.setBusy(true);
    this.trophies!.setEnabled(false);
    this.bar.show(mix, this.night.seats[seat]!.name);
  }

  private barClosed(): void {
    for (const d of this.night.drinks) d?.stop();
    this.ui?.setBusy(false);
    this.trophies?.setEnabled(true);
  }

  private drinkKey(o: DrinkOrder): string {
    const key = `sushi-drink-${o.id}${o.zeroProof ? '-zero' : ''}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drinkIcon(o));
    return key;
  }

  // ---------- serving ----------
  /** What the plate still needs before it can go out. */
  private missing(seat: number): string {
    const p = this.night.plates[seat];
    switch (this.night.step(seat)) {
      case 'slice': { const n = p.slices.filter((s) => !s).length; return `Cut ${n} more ${n === 1 ? 'slice' : 'slices'} first`; }
      case 'build': return p.style ? `Finish building the ${p.style.toLowerCase()} first` : 'Pick a style and build it first';
      case 'finish': return 'Pick a finish first, or leave it plain';
      default: return `Make the ${drinkById(this.night.drinks[seat]!.order.id).name} first`;
    }
  }

  private serve(): void {
    if (this.busy() || this.stroke) return;
    const seat = this.seat();
    if (seat < 0) return;
    if (!this.night.ready(seat)) { this.flash(this.missing(seat), 'warn'); return; }
    this.drawCounter();
    const drink = this.night.drinks[seat]?.order ?? null, last = (this.night.seats[seat]!.platter?.left ?? 1) === 1;
    const fly = this.plates[seat].snapshot().setDepth(35);
    if (drink && last) fly.add(this.add.image(DRINK_DX, PLATE.h / 2 - 2, this.drinkKey(drink)).setOrigin(0.5, 1));
    const plate = this.night.serve(seat, { tightPack: state.tightPack })!;
    const { order } = plate.guest;
    const awards = recordPlate(plate.pay, plate.perfect, order.kind === 'sushi' ? order.fish.species : undefined);
    this.ui!.focused?.blur();
    const next = plate.more ? seat : [1, 2].map((k) => (seat + k) % MAX_SEATED_CUSTOMERS).find((i) => this.night.seats[i]);
    this.pick(next ?? -1);

    const v = this.guests[seat], sx = fly.x, sy = fly.y, tx = v.x, ty = GUEST_FEET_Y - 14;
    this.tweens.addCounter({
      from: 0, to: 1, duration: SERVE_FLY_MS, ease: 'Sine.easeInOut',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        fly.setPosition(Phaser.Math.Linear(sx, tx, t), Phaser.Math.Linear(sy, ty, t) - Math.sin(t * Math.PI) * 14);
      },
      onComplete: () => {
        fly.destroy();
        this.ratePlate(seat, plate);
        if (plate.guest.platter && !plate.more && this.festival) this.flash(this.festival.platterDone(plate.platter), 'good', 2600);
        this.tipX = tx;
        const ranks = this.regulars!.served(seat, plate, plate.drink > 0); // first, so the tips keep clear of what they say
        if (plate.drink > 0 && drink) this.popTip(tx, plate.drink, this.drinkKey(drink), 104);
        if (plate.cat > 0) { const { x, y } = this.cat.tipAt; this.popTip(x, plate.cat, pawTexture(this), y); this.cat.admire(v); }
        showAwards(this, [...awards, ...ranks]);
      },
    });
  }

  /** Rating popup by the guest once the plate lands. With their whole order out, they leave and the next in line sits down. */
  private ratePlate(seat: number, p: ServedSushi): void {
    const v = this.guests[seat];
    const mood = p.perfect ? 'Perfect!' : p.acc >= 0.85 ? 'Great' : p.acc >= 0.6 ? 'Nice' : p.acc >= 0.35 ? 'Hmm...' : 'Yikes';
    const color = p.acc >= 0.6 ? GLASS.mint : p.acc >= 0.35 ? GLASS.amber : GLASS.rose;
    const streak = p.streakBonus > 0 ? `\nstreak +${Math.round(p.streakBonus * 100)}%` : '';
    const label = inked(this, 0, 0, `${mood} +${money(p.total - p.drink - p.cat - p.platter - p.trending - p.regular)}${streak}`, { origin: [0.5, 0.5], color, align: 1, bold: true });
    const w = label.width + 12, ht = label.height + 5;
    const bg = this.add.graphics();
    glassPanel(bg, -w / 2, -ht / 2, w, ht, { tone: 'night', radius: Math.min(ht / 2, 6), alpha: 1.2 });
    const pop = asHud(this.add.container(v.x, 76, [bg, label]).setDepth(30));
    this.tweens.add({ targets: pop, y: 54, alpha: 0, duration: 1400, delay: 400, onComplete: () => pop.destroy() });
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
    const label = inked(this, icon.width + 3, 0, `+${money(tip)}`, { origin: [0, 0.5], color: GLASS.amber, bold: true, scale: 1.2 });
    const w = icon.width + 3 + label.width, ht = icon.height + 4;
    const bg = this.add.graphics();
    glassPanel(bg, -6, -ht / 2, w + 13, ht, { tone: 'night', radius: 9, alpha: 1.2 });
    const pop = asHud(this.add.container(Math.round(this.regulars!.tipX(x, w + 14) - w / 2), y, [bg, icon, label])).setDepth(47).setScale(0.3).setAlpha(0);
    this.tweens.add({ targets: pop, scale: 1, alpha: 1, duration: 200, delay: 140, ease: 'Back.easeOut', onStart: () => audio.clink() });
    this.tweens.add({ targets: pop, y: y - 16, alpha: 0, duration: 700, delay: 1150, ease: 'Sine.easeIn', onComplete: () => pop.destroy() });
  }

  /** "Perfect!" stamp slams onto the screen with a coin burst from the guest. */
  private perfectStamp(x: number, y: number): void {
    audio.perfect();
    rumble('perfect');
    this.coinFx.explode(16, x, y);
    // `scale: 3` is the font size, so the slam tweens object scale 2 -> 1.
    const label = inked(this, 0, 0, 'Perfect!', { scale: 3, color: GLASS.navy, origin: [0.5, 0.5], shadow: false, bold: true });
    const w = label.width + 22, ht = 30, bg = this.add.graphics();
    bg.fillStyle(GLASS.shadow, 0.3).fillRoundedRect(-w / 2, -ht / 2 + 2, w, ht, 6);
    bg.fillStyle(GLASS.gold, 0.96).fillRoundedRect(-w / 2, -ht / 2, w, ht, 6);
    bg.lineStyle(1, 0xffffff, 0.85).strokeRoundedRect(-w / 2, -ht / 2, w, ht, 6);
    const stamp = asHud(this.add.container(240, 96, [bg, label])).setDepth(45).setAngle(-6).setScale(2).setAlpha(0);
    this.tweens.add({ targets: stamp, scale: 1, alpha: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: stamp, alpha: 0, y: 80, duration: 400, delay: 750, onComplete: () => stamp.destroy() });
    this.cameras.main.shake(90, 0.004);
  }

  private flash(msg: string, tone: Tone, ms?: number): void { laneNote(this, msg, ms, tone); }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.ending = true;
    this.ui?.setCloseEnabled(false);
    this.bar?.close();
    this.trophies?.close();
    this.regulars?.close();
    audio.stopLoops();
    const { night } = this;
    state.unserved = night.hungry;
    // Fish nobody has cut stay raw in the cooler for the Harbor's Special Orders board.
    state.cooler = night.leftovers();
    state.caught = [];
    goTo(this, 'NightSummary');
  }

  // ---------- loop ----------
  update(_t: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, MAX_DT), frozen = !!this.pause?.paused;
    if (this.lit && !frozen) this.dusk += (state.served.length / this.night.total - this.dusk) * (1 - Math.exp(-dt * 1.2));
    const set3d = this.set3d?.current;
    if (set3d) set3d.setLive(this.live());
    else this.art?.update(frozen ? 0 : dt, this.live());
    if (!frozen) this.festival?.update(dt, !!set3d);
    if (!frozen) this.cat.update(deltaMs / 1000);
    if (!this.lit) return;
    if (frozen || this.regulars?.reading) { this.stroke = null; this.held.clear(); return; }
    this.night.update(dt);
    if (this.bar?.open) this.bar.update(dt);
    this.stickKnife(dt);
    for (const [id, t] of this.held) {
      this.held.set(id, t + dt);
      if (t >= KNIFE.holdDelay) this.step(id, KNIFE.pxPerSec * dt, KNIFE.degPerSec * dt);
    }
    this.drawCounter();
    this.drawKnife(dt);
    this.updateUi();
    this.keepRing();
    // Everyone has been served: wrap up the night.
    if (this.night.done && !this.ending) {
      this.ending = true;
      this.flash('Everyone is fed. The sun is almost down.', 'good', AUTO_END_NIGHT_DELAY * 1000);
      this.time.delayedCall(AUTO_END_NIGHT_DELAY * 1000, () => this.finish());
    }
  }

  /** Plates and drinks on the shelf, with corners around the picked one. */
  private drawCounter(): void {
    const { night } = this, g = this.marker.clear();
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) {
      const guest = night.seats[i], p = night.plates[i], o = guest?.order;
      // Phaser draws over the 3D set, so the guests' legs are cut off where the shelf hides them.
      const s = this.guests[i];
      s.setCrop(0, 0, s.width, Phaser.Math.Clamp(Math.ceil((SHELF.y - s.y + s.displayHeight) / s.scaleY), 0, s.height));
      this.plates[i].set(!o ? null : o.kind === 'small'
        ? { style: null, parts: 0, slices: 0, finish: null, species: o.fish.map((f) => f.species) }
        : { style: p.style, parts: p.parts, slices: CUT_DEFS[o.cut].slices, finish: p.finish, species: [o.fish.species] });
      const mix = night.drinks[i];
      this.drinkImgs[i].setVisible(!!mix?.done);
      if (mix?.done) this.drinkImgs[i].setTexture(this.drinkKey(mix.order));
      if (guest && i === this.selected) {
        const l = SEAT_X[i] - PLATE.w / 2 - 5, r = SEAT_X[i] + PLATE.w / 2 + 5, t = PLATE.y - PLATE.h / 2 - 2, b = PLATE.y + PLATE.h / 2 + 3;
        // Dark under bright, so the corners stand out on the pale wood.
        for (const [color, edge] of [[0x4a2c1c, 1], [night.ready(i) ? 0x8ce07c : 0xffd84a, 0]]) {
          g.fillStyle(color);
          const thick = 1 + edge * 2;
          for (const x of [l, r - 7]) g.fillRect(x - edge, t - edge, 6 + thick, thick).fillRect(x - edge, b - 1 - edge, 6 + thick, thick);
          for (const x of [l, r - 1]) g.fillRect(x - edge, t - edge, thick, 4 + thick).fillRect(x - edge, b - 5 - edge, thick, 4 + thick);
        }
      }
    }
  }

  private drawKnife(dt: number): void {
    const seat = this.seat(), o = this.sushi(seat), slicing = this.night.step(seat) === 'slice';
    if (!slicing) this.stroke = null;
    let aim: Slash | null = null, tip = FILLET.y - 2;
    if (slicing && !this.bar?.open && !this.trophies?.open && !this.choosing()) {
      aim = this.aim;
      if (this.hover) { aim = this.pointerAim(this.hover); tip = this.hover.y; }
    }
    this.knife.aim(aim, tip);

    let target = -1;
    const cuts = o ? this.night.plates[seat].slices : [];
    if (aim && o) {
      const away = guideLines(o.cut).map((l) => Math.abs(l.at - aim.at));
      target = away.indexOf(Math.min(...away));
      if (cuts[target]) target = -1;
    }
    this.fillet.set(o && !this.laid(seat).includes('Fish') ? { species: o.fish.species, cut: o.cut, slices: cuts, target } : null);

    const { trail } = this, g = this.trailG.clear();
    trail.fade = Math.max(0, trail.fade - dt);
    const points = this.stroke?.points ?? (trail.fade > 0 ? trail.points : []);
    const alpha = this.stroke ? 1 : trail.fade / TRAIL_FADE;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      g.lineStyle(2, 0x2a2632, 0.25 * alpha).lineBetween(a.x + 1, a.y, b.x + 1, b.y).lineStyle(1, 0xfff6e0, 0.85 * alpha).lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  /** Where the blade lies under the pointer: upright until a stroke shows its lean. */
  private pointerAim(p: Point): Slash {
    const from = this.stroke?.points[0], dy = from ? p.y - from.y : 0;
    const tilt = from && Math.abs(dy) > 8 ? Phaser.Math.Clamp(Phaser.Math.RadToDeg(-Math.atan((p.x - from.x) / dy)), -KNIFE.maxTilt, KNIFE.maxTilt) : 0;
    return { at: p.x + (p.x - slashX({ at: p.x, tilt }, p.y)), tilt };
  }

  private updateUi(): void {
    const ui = this.ui!, { night } = this;
    for (let i = 0; i < MAX_SEATED_CUSTOMERS; i++) ui.setTicket(i, this.ticketView(i));
    ui.setTray(this.trayView());
    ui.setTop({
      night: state.day, rating: state.rating, earned: money(night.earnings), left: night.guestsLeft,
      streak: night.streak, streakPct: Math.round(Math.max(0, night.streak - 1) * STREAK_BONUS_PER_PLATE * 100),
    });
    ui.setCloseLabel(night.done ? 'End the night' : 'Close up');
  }

  private src(key: string, make: () => string): string {
    let src = this.icons.get(key);
    if (!src) this.icons.set(key, src = make());
    return src;
  }
  private partSrc(p: SushiPart, species: string): string {
    // The tray is built before the first guest sits; its fish is painted once the order is known.
    const fish = species || this.night.queue.flatMap((g) => (g.order.kind === 'sushi' ? [g.order.fish.species] : g.order.fish.map((f) => f.species)))[0];
    return this.src(`part-${p}-${p === 'Fish' ? fish : ''}`, () => partIcon(p, fish).toDataURL());
  }

  private ticketView(i: number): SushiTicketView | null {
    const guest = this.night.seats[i];
    if (!guest) return null;
    const o = guest.order, p = this.night.plates[i], mix = this.night.drinks[i];
    const fish = o.kind === 'sushi' ? [o.fish] : o.fish;
    const mark = (got: string | null, want: string): TagFact['state'] => (got === null ? 'todo' : got === want ? 'done' : 'off');
    return {
      guest: guest.name,
      order: orderText(guest),
      dish: o.kind === 'sushi' ? speciesById(o.fish.species).shortName : SMALL_PLATE.name,
      icons: [...new Set(fish.map((f) => fishTexture(f.species)))].map((k) => this.src(k, () => this.textures.getBase64(k))),
      craving: state.craves(fish[0]),
      facts: o.kind === 'small' ? [] : [
        { text: o.style, state: mark(p.style, o.style) },
        { text: `${o.cut}, ${p.slices.length}`, state: p.slices.every(Boolean) ? 'done' : 'todo' },
        { text: o.finish, state: mark(p.finish, o.finish), swatch: hexCss(FINISH_COLORS[o.finish]) },
      ],
      drink: mix && { icon: this.src(this.drinkKey(mix.order), () => drinkIcon(mix.order).toDataURL()), name: drinkById(mix.order.id).name, zeroProof: mix.order.zeroProof, done: mix.done },
      ready: this.night.ready(i),
      selected: i === this.selected,
      platter: platterView(guest.platter, (d) => {
        const key = fishTexture(d.fish.species);
        return { name: speciesById(d.fish.species).shortName, icon: this.src(key, () => this.textures.getBase64(key)), started: d.work.wiped || d.work.slices.some(Boolean) };
      }),
    };
  }

  private trayView(): SushiTrayView {
    const seat = this.seat(), { night } = this, o = this.sushi(seat);
    const view: SushiTrayView = { mode: 'none', say: '', pad: null, counter: this.choosing() ? { start: null } : null, cuts: [], tilt: 0, canWipe: null, style: null, laid: [], species: '', finish: null, drink: 'none', ready: false };
    if (seat < 0) return { ...view, say: night.done ? 'That was the last plate' : 'The next guest is on their way' };
    const p = night.plates[seat], mix = night.drinks[seat], step = night.step(seat)!;
    view.drink = !mix ? 'none' : mix.done ? 'done' : 'todo';
    view.ready = step === 'serve';
    const toServe = step === 'drink' && mix ? `Now the ${drinkById(mix.order.id).name}` : 'Ready to serve';
    if (!o) return { ...view, mode: 'small', say: `Small fish go out as they are. ${toServe}` };
    if (view.counter) view.counter.start = p.style || p.slices.some(Boolean) ? 'Back to their plate' : 'Start their plate';
    Object.assign(view, { style: p.style, laid: this.laid(seat), species: o.fish.species, finish: p.finish });
    if (step === 'slice') {
      return { ...view, mode: 'slice', pad: 'slice', say: 'Drag along each guide line, or use the arrow keys and Space', cuts: p.slices.map((s) => s && s.score >= SLICE.perfect), tilt: CUT_DEFS[o.cut].tilt, canWipe: this.night.canWipe(seat) };
    }
    if (step === 'build') return { ...view, mode: 'build', pad: 'build', say: p.style ? 'Add the parts in order' : 'Pick the style', canWipe: this.night.canWipe(seat) };
    return { ...view, mode: 'finish', pad: step === 'finish' ? 'finish' : null, say: step === 'finish' ? 'Brush on a finish' : toServe };
  }
}
