// The Food Truck in the evening vignette: tonight's kitchen on the sand, and, outside the Pier Sunset Restaurant, the
// truck and the first grill parked for good. Both wear the paint from the studio. Scenery only.
import type Phaser from 'phaser';
import { TRUCK_PIC, TRUCK_SHAPE as S } from '../../config/truckStudioData';
import type { TruckLook } from '../../systems/TruckLook';
import { addHiResTexture } from '../hires';
import { CAMPING_GRILL, paintCampingGrill } from '../truck/campingGrill';
import { truckCanvas, truckTexture } from '../truck/truckPicture';

/** Picture pixels per stage unit: three canvas pixels each on the sand, two beside the restaurant, which stands further off. */
const NEAR = 4 / 3, FAR = 2;
/** Bottom left of the truck on the sand. */
export const PARKED = { x: 158, y: 113 };
/** Beside the restaurant, on the boardwalk: bottom left of the truck, and the middle of the grill's crate. */
export const TRIBUTE = { truck: { x: 252, y: 111 }, grill: { x: 243, y: 112 } };
const WINDOW_LIT = 'vig-truck-window';

const at = (x: number, y: number) => ({ x: PARKED.x + x / NEAR, y: PARKED.y - (TRUCK_PIC.h - y) / NEAR });

export interface ParkedTruck {
  /** The serving window lit from inside, to fade in over the dark one. */
  lit: Phaser.GameObjects.Image;
  window: { x: number; y: number };
  hem: [{ x: number; y: number }, { x: number; y: number }];
  vent: { x: number; y: number };
}

export function parkTruck(scene: Phaser.Scene, look: TruckLook | null): ParkedTruck {
  scene.add.image(PARKED.x, PARKED.y, truckTexture(scene, look, NEAR)).setOrigin(0, 1).setDepth(12);
  const { window: w, hatch, ledge } = S;
  if (!scene.textures.exists(WINDOW_LIT)) {
    const c = document.createElement('canvas'); c.width = w.x1 - w.x0 + 1; c.height = ledge.y0 - w.y0;
    c.getContext('2d')!.drawImage(truckCanvas(null, { lit: 1 }), -w.x0, -w.y0);
    addHiResTexture(scene, WINDOW_LIT, c, NEAR);
  }
  const corner = at(w.x0, w.y0);
  return {
    lit: scene.add.image(corner.x, corner.y, WINDOW_LIT).setOrigin(0),
    window: at((w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2),
    hem: [at(hatch.x0, hatch.y1 + 1), at(hatch.x1, hatch.y1 + 1)], vent: at(87, 4),
  };
}

export function parkTribute(scene: Phaser.Scene, look: TruckLook | null): void {
  if (!scene.textures.exists(CAMPING_GRILL)) addHiResTexture(scene, CAMPING_GRILL, paintCampingGrill());
  scene.add.image(TRIBUTE.truck.x, TRIBUTE.truck.y, truckTexture(scene, look, FAR)).setOrigin(0, 1).setDepth(12);
  scene.add.image(TRIBUTE.grill.x, TRIBUTE.grill.y, CAMPING_GRILL).setOrigin(0.5, 1).setDepth(14);
}
