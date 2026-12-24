// What the chef handles: the fillet and its cuts, the knife, and the plates as they're built.
import Phaser from 'phaser';
import type { Cut, Finish, SushiPart, SushiStyle } from '../../config/sushiData';
import type { Slice, Slash } from '../../systems/SushiCounter';

/** The fillet on the board with its guide lines and finished cuts, in both graphics modes. */
export class FilletView {
  readonly root: Phaser.GameObjects.Container;
  constructor(scene: Phaser.Scene) { this.root = scene.add.container(0, 0); }
  /** Null clears the board. `target` is the guide line the knife is nearest to, or -1. */
  set(_v: { species: string; cut: Cut; slices: readonly (Slice | null)[]; target: number } | null): void {}
}

/** The knife over the board. */
export class KnifeView {
  readonly root: Phaser.GameObjects.Container;
  constructor(scene: Phaser.Scene) { this.root = scene.add.container(0, 0); }
  /** Point the blade along `slash` with its tip at height y. Null puts the knife away. */
  aim(_slash: Slash | null, _y: number): void {}
  /** The keyboard's straight chop along the slash it's aimed at. */
  chop(): void {}
}

export interface PlateLook {
  /** Null for a small plate. */
  style: SushiStyle | null;
  /** Parts laid so far (STYLE_PARTS order). */
  parts: number;
  slices: number;
  finish: Finish | null;
  /** The order's fish, one id for sushi or up to three for a small plate. */
  species: readonly string[];
}

/** A guest's plate on the shelf. `x, y` is the plate's middle (layout PLATE). */
export class PlateView {
  readonly root: Phaser.GameObjects.Container;
  constructor(scene: Phaser.Scene, x: number, y: number) { this.root = scene.add.container(x, y); }
  /** Null hides the plate. */
  set(_v: PlateLook | null): void {}
  /** A loose copy of the plate as it looks now, for flying to the guest. */
  snapshot(): Phaser.GameObjects.Container { return this.root.scene.add.container(this.root.x, this.root.y); }
}

/** A tray icon for a part, 20x16 px. `species` colours the fish. */
export function partIcon(_part: SushiPart, _species: string): HTMLCanvasElement {
  return Object.assign(document.createElement('canvas'), { width: 20, height: 16 });
}
