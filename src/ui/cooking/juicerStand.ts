// The Fruit Squeezing Stand on the Beach Grill's deck (v0.8): tonight's jug, and the 2D Lite sprite of the
// stand. The 3D set builds its own from the same jug; the close-up you play is ui/dom/juicerOverlay.ts.
import Phaser from 'phaser';
import { fruitById, SQUEEZE, type FruitId } from '../../config/fruitStandData';
import { paintStand, STAND_H, STAND_W } from '../fruit/standArt';

/** Tonight's jug. Closing the stand halfway keeps all of it. */
export interface Jug {
  fruit: FruitId;
  /** Which of the fruits on the board are cut. The fruit can't change once one is. */
  cut: boolean[];
  pressed: number;
  /** Glasses that went out with a plate. */
  poured: number;
  /** The Food Truck's Smoothie Station blends a second fruit in with `fruit`. */
  mix?: FruitId;
}
export const newJug = (fruit: FruitId): Jug => ({ fruit, cut: Array(SQUEEZE.fruits).fill(false), pressed: 0, poured: 0 });
/** A blended smoothie fills the jug in one go. */
export const fillJug = (j: Jug): void => { j.pressed = SQUEEZE.fruits; };
export const jugFull = (j: Jug): boolean => j.pressed >= SQUEEZE.fruits;
/** How full it looks, 0-1. It drifts down as glasses go out, but never runs low. */
export const jugLevel = (j: Jug): number => (jugFull(j) ? Math.max(0.6, 1 - j.poured * 0.04) : j.pressed / SQUEEZE.fruits);

/** Where the stand sits on the deck, in world px: right of every grill tier and its fan, above the trays. */
export const STAND_AT = { x: 403, y: 120, w: STAND_W, h: STAND_H };
const KEY = 'juicer-stand';

export class JuicerStand {
  private tex: Phaser.Textures.CanvasTexture;

  constructor(scene: Phaser.Scene, jug: Jug) {
    this.tex = scene.textures.exists(KEY) ? scene.textures.get(KEY) as Phaser.Textures.CanvasTexture : scene.textures.createCanvas(KEY, STAND_W, STAND_H)!;
    scene.add.image(STAND_AT.x, STAND_AT.y, KEY).setOrigin(0).setDepth(-12);
    this.show(jug);
  }

  show(jug: Jug): void {
    const fill = jugLevel(jug);
    this.tex.clear();
    this.tex.getContext().drawImage(paintStand({ tint: fill ? fruitById(jug.fruit).tint : null, fill }, jug.fruit), 0, 0);
    this.tex.refresh();
  }
}
