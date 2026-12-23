// Surfboards tab on the Harbor (v0.8): the three saved boards. Rules live in systems/SurfboardRack.ts.
import Phaser from 'phaser';

export interface SurfboardModal {
  readonly isOpen: boolean;
  open(): void;
  /** Returns true if it was open. */
  close(): boolean;
}

/** `changed` runs after any edit, so the Harbor can redraw its rack and showcase board. */
export function createSurfboardModal(_scene: Phaser.Scene, _on: { changed(): void }): SurfboardModal {
  return { isOpen: false, open: () => {}, close: () => false };
}
