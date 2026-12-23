// The player's own things as plain canvases for the 3D sets: their boat, their fisher, their cat.
import type Phaser from 'phaser';
import type { CatCosmetics } from '../../config/catCosmeticsData';
import { boatLayers, currentBoatLook, type BoatLook } from '../../ui/boatArt';
import { drawCatPose, type CatPoseState } from '../../ui/shop/harborArt';
import { boatFrom, type BoatArt, type Canvas, makeCanvas } from './sprites';

/** The player's boat with its paint, decal and rival stickers. */
export const playerBoat = (look: BoatLook = currentBoatLook()): BoatArt => boatFrom(look.level, boatLayers(look));

/**
 * Run one of the game's Graphics painters on a plain canvas (fillStyle + fillRect painters only, which
 * is how all the small sprites are drawn).
 */
export function paintCanvas(w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void): Canvas {
  return makeCanvas(w, h, (ctx) => {
    const g = {
      fillStyle(c: number, a = 1) { ctx.fillStyle = `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`; return g; },
      fillRect(x: number, y: number, rw: number, rh: number) { ctx.fillRect(x, y, rw, rh); return g; },
    };
    draw(g as unknown as Phaser.GameObjects.Graphics);
  });
}

/** Room for the biggest, fluffiest cat with its tail out; the paws stand on the bottom row. */
export const CAT_W = 40, CAT_H = 28;
/** The player's customized cat in a pose, standing in the middle of a CAT_W x CAT_H canvas and facing right. */
export function playerCat(look: CatCosmetics, st: Partial<CatPoseState> = {}): Canvas {
  return paintCanvas(CAT_W, CAT_H, (g) => { drawCatPose(g, look, 13, CAT_H, { pose: 'sit', blink: false, happy: false, mouth: false, step: false, t: 0, ...st }); });
}
