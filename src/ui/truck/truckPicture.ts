// The Food Truck as a canvas or a Phaser texture.
import type Phaser from 'phaser';
import { TRUCK_PIC } from '../../config/truckStudioData';
import type { TruckLook } from '../../systems/TruckLook';
import { addHiResTexture } from '../hires';
import { truckKey, truckPixelsOf, type TruckDress } from './truckPixels';

const { w: W, h: H } = TRUCK_PIC;

export function truckCanvas(look: TruckLook | null, dress?: TruckDress): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  c.dataset.look = truckKey(look);
  const ctx = c.getContext('2d')!, img = ctx.createImageData(W, H);
  img.data.set(truckPixelsOf(look, dress).subarray(0, img.data.length));
  ctx.putImageData(img, 0, 0);
  return c;
}

/** The small picture on the Harbor card. */
export const truckThumb = (look: TruckLook | null): HTMLCanvasElement => truckCanvas(look, { lit: 1 });

/** A texture of the truck at `density` pixels per world unit, painted once for each paint job. */
export function truckTexture(scene: Phaser.Scene, look: TruckLook | null, density: number, dress: TruckDress = {}): string {
  const key = `${truckKey(look)}-${density}-${dress.hatch ?? 'open'}-${dress.lit ?? 0}`;
  if (!scene.textures.exists(key)) addHiResTexture(scene, key, truckCanvas(look, dress), density);
  return key;
}
