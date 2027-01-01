// One cat and one player: the pointer aims the laser, treats and pets land in CatCare, and the chase is painted. The Harbor
// and the three night scenes each make one, with their own strip and floor.
import type Phaser from 'phaser';
import { PAD } from '../../config/controlsData';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/gameConfig';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { catLookOf, collarOn, feedFish, feedTreat, isFull, petCat, playedWithCat } from '../../systems/CatCare';
import { aimDot, CatChase, type CatAct, type PlayTally, type Strip } from '../../systems/CatChase';
import { keepOn } from '../../systems/YarnBall';
import { countPet } from '../../systems/Trophies';
import { uiRoot } from '../dom/UiOverlay';
import { device, isHeld, padStick } from '../actions';
import type { Pen } from '../shop/catStyle';
import { type Heart, paintPlay } from './catActs';

export interface Rect { x: number; y: number; w: number; h: number; }
export interface CatSpot {
  strip: Strip;
  home: number;
  /** World y of the planks. */
  floor: number;
  /** How far above and below the floor the pointer still aims the dot. */
  reach: { up: number; down: number };
  /** Draw him asleep while nobody plays. Off where a daily routine draws him. */
  naps: boolean;
  /** Food on show, which the dot keeps off. */
  food?: () => readonly Rect[];
  /** From a screen point to this spot's own coordinates, where a 3D set puts them elsewhere. */
  toSpot?: (x: number, y: number) => { x: number; y: number };
  /** And back, to see what covers the dot. */
  toScreen?: (x: number, y: number) => { x: number; y: number };
  /** Where you stand on it, which is where he brings the yarn. Left out where there is no fetch. */
  you?: () => number;
  /** Whether the view takes the pointer. A drag ends, unthrown, once a menu or a sheet opens over it. */
  live?: () => boolean;
  /** Care, bond, the jar or the toy in your hand changed. */
  changed?: () => void;
}

const HEART_SEC = 1.4;
/** Today's pounces, wherever he plays. */
let tally: PlayTally & { day: number } = { day: 0, pounces: 0 };
/** World px the pointer has to travel for a press to be a drag. Its speed over at least the last FLICK_MS is the flick, unless the hand rested for REST_MS before it let go. */
const DRAG_PX = 5, FLICK_MS = 50, REST_MS = 160;
/** Seconds between purrs, so quick petting doesn't stack them. */
const PURR_GAP = 1.1;
/** A finger points only once it is down. */
const MOVES = ['pointermove', 'pointerdown'] as const;
const CARDS = '.glass, .ui-interactive, button:not(.world-spot), [role="dialog"]';
/** Whether a card or a button covers a point of the game's 480x270 screen. */
function cardAt(x: number, y: number, canvas: DOMRect): boolean {
  const cx = canvas.left + (x / GAME_WIDTH) * canvas.width, cy = canvas.top + (y / GAME_HEIGHT) * canvas.height;
  return [...uiRoot().querySelectorAll<HTMLElement>(CARDS)].some((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  });
}

export class CatPlay {
  readonly chase: CatChase;
  laser = false;
  private t = 0;
  private purrAt = -PURR_GAP;
  private hearts: Heart[] = [];
  private pointer: { x: number; y: number } | null = null;
  /** Which mouse or finger set it. */
  private finger = 0;
  /** The ball in your fingers: where the press began, whether it has turned into a drag, and the trail it left. */
  private drag: { finger: number; from: { x: number; y: number }; moved: boolean; trail: { at: number; x: number; h: number }[] } | null = null;

  constructor(private readonly scene: Phaser.Scene, readonly spot: CatSpot) {
    if (tally.day !== state.day) tally = { day: state.day, pounces: 0 };
    this.chase = new CatChase(spot.strip, spot.home, Math.random, {
      hearts: () => this.puff(3),
      purr: () => { if (this.t - this.purrAt > PURR_GAP) { audio.purr('tom'); this.purrAt = this.t; } },
      crunch: () => audio.crunch(),
      played: () => { if (playedWithCat(state)) { this.puff(2); spot.changed?.(); } },
      bounced: (speed) => audio.thump(Math.min(0.3, speed / 600)),
      returned: () => audio.meow('tom', 0.7),
      stowed: () => spot.changed?.(),
      petted: () => { if (petCat(state)) { countPet(state); spot.changed?.(); } },
    }, tally);
    const move = (e: PointerEvent) => {
      // One finger has the ball. With no button down, its release was lost outside the window.
      if (this.drag && e.type === 'pointermove' && e.pointerId === this.drag.finger && !e.buttons) this.putBack();
      if (this.drag && e.pointerId !== this.drag.finger) return;
      this.finger = e.pointerId;
      const r = this.canvas();
      this.pointer = { x: ((e.clientX - r.left) / r.width) * GAME_WIDTH, y: ((e.clientY - r.top) / r.height) * GAME_HEIGHT };
      this.pull(e.timeStamp);
    };
    const release = (e: PointerEvent) => {
      this.chase.release();
      if (e.pointerId !== this.drag?.finger) return;
      if (e.type === 'pointercancel') this.putBack(); else this.letFly(e.timeStamp);
    }, types = ['pointerup', 'pointercancel'] as const, blur = () => this.putBack();
    for (const t of MOVES) window.addEventListener(t, move, true);
    for (const t of types) window.addEventListener(t, release);
    window.addEventListener('blur', blur);
    scene.events.once('shutdown', () => {
      for (const t of MOVES) window.removeEventListener(t, move, true);
      for (const t of types) window.removeEventListener(t, release);
      window.removeEventListener('blur', blur);
    });
  }

  private canvas(): DOMRect { return this.scene.game.canvas.getBoundingClientRect(); }

  setLaser(on: boolean): void {
    this.laser = on;
    if (on) this.stow();
    if (on && device.now === 'pad') this.pointer = this.onFloor(this.chase.x);
    if (!on) this.chase.setDot(null);
  }

  /** Offer a treat from the jar. True when he ate it. */
  treat(): boolean {
    if (feedTreat(state)) { this.ate(); return true; }
    if (isFull(state)) this.chase.sniff();
    return false;
  }
  /** Offer one fish. True when he ate it. */
  fish(id: number): boolean {
    if (feedFish(state, id)) { this.ate(); return true; }
    if (isFull(state)) this.chase.sniff();
    return false;
  }
  private ate(): void { this.chase.feed(); this.puff(2); this.spot.changed?.(); }

  // ---------- fetch ----------

  /** Whether the yarn is out, so a press on the view throws it. */
  get yarnOut(): boolean { return this.chase.yarn !== null; }
  /** Take the yarn out, or put it away. */
  toggleYarn(): void {
    if (this.yarnOut) { this.stow(); return; }
    if (!state.catCare.yarn || !this.spot.you) return;
    this.setLaser(false);
    this.chase.takeYarn(this.spot.you());
    if (device.now === 'pad') this.pointer = this.onFloor(this.downPier());
    this.spot.changed?.();
  }
  private stow(): void {
    this.drag = null;
    if (!this.yarnOut) return;
    this.chase.stowYarn();
    this.spot.changed?.();
  }
  /** A press on the view with the yarn out: the start of a drag, or of a click. */
  grabYarn(): void { if (!this.drag && this.chase.inHand() && this.pointer) this.drag = { finger: this.finger, from: { ...this.pointer }, moved: false, trail: [] }; }
  /** Throw it where the aim is, or down the pier while nothing aims. */
  lob(): void { if (this.chase.lobYarn(this.lobAim() ?? this.downPier())) audio.whoosh(0.2); }
  /** A good throw from where you stand. */
  private downPier(): number { const { strip, you } = this.spot, at = you!(); return at + ((strip.x0 + strip.x1) / 2 - at) * 1.2; }

  /** End a drag without a throw: the ball is back at your feet. */
  private putBack(): void {
    if (!this.drag) return;
    this.drag = null;
    if (this.chase.inHand()) this.chase.takeYarn(this.spot.you!());
  }

  /** The ball follows the pointer once it has moved far enough to mean it. */
  private pull(at: number): void {
    const d = this.drag, p = this.pointer;
    if (!d || !p) return;
    if (this.spot.live?.() === false) { this.putBack(); return; }
    d.moved ||= Math.hypot(p.x - d.from.x, p.y - d.from.y) >= DRAG_PX;
    if (!d.moved) return;
    const s = this.spot.toSpot?.(p.x, p.y) ?? p;
    d.trail.push({ at, x: s.x, h: this.spot.floor - s.y });
    this.chase.liftYarn(s.x, this.spot.floor - s.y);
  }
  private letFly(at: number): void {
    const d = this.drag;
    if (this.spot.live?.() === false) this.putBack();
    if (!d || !this.drag) return;
    this.drag = null;
    if (!d.moved) { this.lob(); return; }
    const b = d.trail.at(-1), a = b && (d.trail.filter((p) => b.at - p.at >= FLICK_MS).at(-1) ?? d.trail[0]), sec = a && b && at - b.at < REST_MS ? (b.at - a.at) / 1000 : 0;
    if (this.chase.flickYarn(sec > 0 ? { vx: (b!.x - a!.x) / sec, vh: (b!.h - a!.h) / sec } : { vx: 0, vh: 0 })) audio.whoosh(0.2);
  }
  /** Where a lob would come down: under the pointer, if it is on the view. */
  private lobAim(): number | null {
    const p = this.pointer;
    if (!p || this.drag?.moved || !this.chase.inHand() || cardAt(p.x, p.y, this.canvas())) return null;
    return keepOn(this.spot.toSpot?.(p.x, p.y).x ?? p.x, this.spot.strip);
  }

  /** A press on him. Letting go anywhere ends it. */
  press(): void { this.chase.press(); }
  letGo(): void { this.chase.release(); }

  /** His hit box, in this spot's coordinates. */
  box(): Rect {
    const lying: readonly CatAct[] = ['routine', 'belly', 'loaf', 'crouch'], low = lying.includes(this.chase.act), h = low ? 15 : 20;
    return { x: this.chase.x - 12, y: this.spot.floor - h - this.chase.air, w: 24, h };
  }

  update(dt: number): void {
    this.t += dt;
    for (const h of this.hearts) { h.age += dt; if (h.age > 0) h.y -= 11 * dt; }
    this.hearts = this.hearts.filter((h) => h.age < HEART_SEC);
    if (this.laser || this.yarnOut) this.padAim(dt);
    if (this.laser) this.chase.setDot(this.aim());
    this.chase.update(dt);
  }

  /** The right stick, or left and right while the yarn is out, walks the spot the mouse would point at. It starts at his feet. */
  private padAim(dt: number): void {
    const stick = padStick(this.scene, 'R'), { y } = stick, x = stick.x || Number(isHeld(this.scene, 'right')) - Number(isHeld(this.scene, 'left'));
    if (!x && !y) return;
    const home = this.onFloor(this.chase.x), at = this.pointer ?? home;
    // It stops at the ends of his strip, where a mouse would take the dot away. Only sideways counts, so its height stays on
    // the floor he chases along.
    const { strip } = this.spot, ends = [this.onFloor(strip.x0 + 1).x, this.onFloor(strip.x1 - 1).x];
    this.pointer = { x: Math.max(Math.min(...ends), Math.min(Math.max(...ends), at.x + x * PAD.laserDot * dt)), y: home.y };
  }

  /** Where a point of his floor is on the screen. */
  private onFloor(x: number): { x: number; y: number } {
    const { toScreen, floor } = this.spot;
    return toScreen ? toScreen(x, floor) : { x, y: floor };
  }

  private aim(): number | null {
    const { strip, floor, reach, food, toSpot, toScreen } = this.spot, screen = this.pointer;
    if (!screen) return null;
    const p = toSpot ? toSpot(screen.x, screen.y) : screen, foods = food?.() ?? [];
    const x = aimDot(p, { ...strip, y0: floor - reach.up, y1: floor + reach.down }, foods, false);
    if (x === null) return null;
    const at = toScreen ? toScreen(x, floor) : { x, y: floor }, canvas = this.canvas();
    return aimDot({ x, y: floor }, { ...strip, y0: floor, y1: floor }, foods, cardAt(screen.x, screen.y, canvas) || cardAt(at.x, at.y, canvas));
  }

  draw(g: Pen): void {
    paintPlay(g, { chase: this.chase, look: catLookOf(state), collar: collarOn(state), floor: this.spot.floor, t: this.t, aim: this.lobAim(), hearts: this.hearts, naps: this.spot.naps });
  }

  /** `n` hearts rising from (x, y), by default from over his head. */
  puff(n: number, x = this.chase.x, y = this.box().y - 1): void {
    for (let i = 0; i < n; i++) this.hearts.push({ x: x + (i - (n - 1) / 2) * 6, y, age: -i * 0.14 });
  }
}
