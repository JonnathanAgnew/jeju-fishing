// The cat and his bowl beside the open cooler, on the packing screen. Drop a small fish in and he eats it on the spot. The
// scene owns the pieces; this owns where the bowl is, what he takes and how he looks.
import type Phaser from 'phaser';
import { MEAL_TIER } from '../../config/catCareData';
import { type CaughtFish, type GameState, state } from '../../state/GameState';
import { catLookOf, collarOn, isFull, snackFish } from '../../systems/CatCare';
import { idle, drawCat } from '../shop/catStyle';
import { CatPlay } from './catPlay';
import { paintBowl } from './catProps';
import { buildCat } from './paintCat';

/** What dropping `f` in the bowl would do. */
export type Offer = 'eat' | 'full' | 'big';
export function offer(s: GameState, f: CaughtFish): Offer {
  if (f.tier > MEAL_TIER) return 'big';
  return isFull(s) || !snackFish(s).some((o) => o.id === f.id) ? 'full' : 'eat';
}
export const REFUSAL: Record<Exclude<Offer, 'eat'>, string> = { big: 'Too big for him. He likes Tier 1 fish', full: 'He’s full for today' };

/** Everything here is drawn twice its Harbor size, to match the fish on the tray, so these are in half world px. */
const ZOOM = 2, CAT_X = 111, BOWL_X = 134, FLOOR = 124.5;
/** Generous, so a fish let go near the bowl or over him still counts. */
const DROP = { x0: 200, x1: 296, y0: 208, y1: 256 };

export class BowlCat {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly play: CatPlay;
  private t = 0;

  /** `below`: the lowest row the cooler takes for itself. */
  constructor(scene: Phaser.Scene, private readonly below: number) {
    this.g = scene.add.graphics().setDepth(6).setScale(ZOOM);
    this.play = new CatPlay(scene, { strip: { x0: CAT_X, x1: CAT_X }, home: CAT_X, floor: FLOOR, reach: { up: 0, down: 0 }, naps: false });
  }

  /** Whether a fish let go here lands in the bowl. */
  hit(x: number, y: number): boolean {
    return x >= DROP.x0 && x <= DROP.x1 && y >= Math.max(this.below, DROP.y0) && y <= DROP.y1;
  }
  onCat(x: number, y: number): boolean { return Math.abs(x / ZOOM - CAT_X) < 10 && y / ZOOM > FLOOR - 21 && y / ZOOM <= FLOOR; }
  pet(): void { this.play.press(); }

  /** True when he ate it: the fish has left the catch. */
  feed(f: CaughtFish): boolean {
    const ate = this.play.fish(f.id);
    if (ate) this.play.chase.facing = 1;
    else if (!isFull(state)) this.play.chase.sniff();
    return ate;
  }

  update(dt: number, held: { f: CaughtFish; x: number; y: number } | null): void {
    this.t += dt;
    this.play.update(dt);
    const g = this.g.clear(), chase = this.play.chase, over = held && this.hit(held.x, held.y), will = held ? offer(state, held.f) : null;
    if (will === 'eat' || over) {
      // A soft ring around the bowl: mint for a fish he'll take, red for one he won't.
      const pulse = 0.55 + 0.35 * Math.sin(this.t * 5);
      g.fillStyle(will === 'eat' ? 0x5ee8a6 : 0xff6a5a, over ? 0.42 : 0.2 * pulse + 0.06).fillEllipse(BOWL_X, FLOOR - 2, 28, 12);
      g.lineStyle(0.75, will === 'eat' ? 0x5ee8a6 : 0xff6a5a, over ? 1 : pulse).strokeEllipse(BOWL_X, FLOOR - 2, 28, 12);
    }
    g.fillStyle(0x140a04, 0.32).fillEllipse(BOWL_X, FLOOR, 20, 4);
    if (!chase.busy) {
      g.fillStyle(0x140a04, 0.32).fillEllipse(CAT_X, FLOOR, 24, 5);
      const big = will === 'eat';
      drawCat(g, buildCat(catLookOf(state), collarOn(state)), { ...idle(this.t), body: 'sit', eyes: big ? 'wide' : 'open', look: held ? (held.x / ZOOM < CAT_X - 6 ? -1 : 1) : this.t % 9 > 6 ? -1 : 1 }, CAT_X, FLOOR);
    }
    this.play.draw(g);
    paintBowl(g, BOWL_X, FLOOR);
  }
}
