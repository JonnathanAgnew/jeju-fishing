// One cat and one player: the pointer aims the laser, treats and pets land in CatCare, and the chase is painted. The Harbor
// and the three night scenes each make one, with their own strip and floor.
import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/gameConfig';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { catLookOf, collarOn, feedFish, feedTreat, isFull, petCat, playedWithCat } from '../../systems/CatCare';
import { aimDot, CatChase, type CatAct, type PlayTally, type Strip } from '../../systems/CatChase';
import { countPet } from '../../systems/Trophies';
import { uiRoot } from '../dom/UiOverlay';
import { device, padStick } from '../actions';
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
  /** Care, bond or the jar changed. */
  changed?: () => void;
}

const HEART_SEC = 1.4;
/** Today's pounces and rolls, wherever he plays. */
let tally: PlayTally & { day: number } = { day: 0, pounces: 0, rolls: 0 };
/** Seconds between purrs, so quick petting doesn't stack them. */
const PURR_GAP = 1.1;
/** World px per second at full stick. */
const PAD_DOT_SPEED = 170;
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

  constructor(private readonly scene: Phaser.Scene, readonly spot: CatSpot) {
    if (tally.day !== state.day) tally = { day: state.day, pounces: 0, rolls: 0 };
    this.chase = new CatChase(spot.strip, spot.home, Math.random, {
      hearts: () => this.puff(3),
      purr: () => { if (this.t - this.purrAt > PURR_GAP) { audio.purr('tom'); this.purrAt = this.t; } },
      crunch: () => audio.crunch(),
      played: () => { if (playedWithCat(state)) { this.puff(2); spot.changed?.(); } },
      petted: () => { if (petCat(state)) { countPet(state); spot.changed?.(); } },
    }, tally);
    const move = (e: PointerEvent) => {
      const r = this.canvas();
      this.pointer = { x: ((e.clientX - r.left) / r.width) * GAME_WIDTH, y: ((e.clientY - r.top) / r.height) * GAME_HEIGHT };
    };
    const release = () => this.chase.release(), types = ['pointerup', 'pointercancel'] as const;
    window.addEventListener('pointermove', move);
    for (const t of types) window.addEventListener(t, release);
    scene.events.once('shutdown', () => {
      window.removeEventListener('pointermove', move);
      for (const t of types) window.removeEventListener(t, release);
    });
  }

  private canvas(): DOMRect { return this.scene.game.canvas.getBoundingClientRect(); }

  setLaser(on: boolean): void {
    this.laser = on;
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

  roll(): boolean { return state.catCare.yarn && this.chase.rollYarn(); }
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
    if (this.laser) this.padAim(dt);
    if (this.laser) this.chase.setDot(this.aim());
    this.chase.update(dt);
  }

  /** The right stick walks the spot the mouse would point at. It starts at his feet. */
  private padAim(dt: number): void {
    const { x, y } = padStick(this.scene, 'R');
    if (!x && !y) return;
    const home = this.onFloor(this.chase.x), at = this.pointer ?? home;
    // It stops at the ends of his strip, where a mouse would take the dot away. Only sideways counts, so its height stays on
    // the floor he chases along.
    const { strip } = this.spot, ends = [this.onFloor(strip.x0 + 1).x, this.onFloor(strip.x1 - 1).x];
    this.pointer = { x: Math.max(Math.min(...ends), Math.min(Math.max(...ends), at.x + x * PAD_DOT_SPEED * dt)), y: home.y };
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
    paintPlay(g, { chase: this.chase, look: catLookOf(state), collar: collarOn(state), floor: this.spot.floor, t: this.t, hearts: this.hearts, naps: this.spot.naps });
  }

  /** `n` hearts rising from (x, y), by default from over his head. */
  puff(n: number, x = this.chase.x, y = this.box().y - 1): void {
    for (let i = 0; i < n; i++) this.hearts.push({ x: x + (i - (n - 1) / 2) * 6, y, age: -i * 0.14 });
  }
}
