// The player's own things as plain canvases for the 3D sets: their boat, their fisher, their cat.
import type Phaser from 'phaser';
import type { CatCosmetics } from '../../config/catCosmeticsData';
import { boatLayers, currentBoatLook, type BoatLook } from '../../ui/boatArt';
import { QUEEN, type CatView } from '../../ui/cat/paintCat';
import { drawCat } from '../../ui/shop/catStyle';
import { drawCatPose, restCat, type CatPoseState } from '../../ui/shop/harborArt';
import { boatFrom, type BoatArt, type Canvas, makeCanvas } from './sprites';

/** The player's boat with its paint, decal and rival stickers. */
export const playerBoat = (look: BoatLook = currentBoatLook()): BoatArt => boatFrom(look.level, boatLayers(look));

/**
 * Run one of the game's Graphics painters on a plain canvas (fillStyle + fillRect painters only, which
 * is how all the small sprites are drawn), at `density` pixels per world unit.
 */
export function paintCanvas(w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void, density = 1): Canvas {
  return makeCanvas(w * density, h * density, (ctx) => {
    ctx.scale(density, density);
    const g = {
      fillStyle(c: number, a = 1) { ctx.fillStyle = `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`; return g; },
      fillRect(x: number, y: number, rw: number, rh: number) { ctx.fillRect(x, y, rw, rh); return g; },
    };
    draw(g as unknown as Phaser.GameObjects.Graphics);
  });
}

/** Room for the biggest, fluffiest cat with its tail out, in world units; the paws stand on the bottom row. */
export const CAT_W = 40, CAT_H = 28;
/** Pixels per world unit of the cat canvases: a Billboard of one wants its scale divided by this. */
export const CAT_DENSITY = 2;
/** The player's customized cat in a pose, standing in the middle of its canvas and facing right. */
export const playerCat = (look: CatCosmetics, st: Partial<CatPoseState> = {}): Canvas =>
  paintCanvas(CAT_W, CAT_H, (g) => { drawCatPose(g, look, CAT_W / 2 - restCat(look, st.pose ?? 'sit').left, CAT_H, { pose: 'sit', blink: false, happy: false, mouth: false, step: false, t: 0, ...st }); }, CAT_DENSITY);
/** The black queen on the same canvas. */
export const queenCat = (view: Partial<CatView> = {}): Canvas => paintCanvas(CAT_W, CAT_H, (g) => { drawCat(g, QUEEN, view, CAT_W / 2, CAT_H); }, CAT_DENSITY);
/** One tail swish as Billboard frames s0..s7: show `s${Math.floor(t * 5) % 8}`. */
export const swish = (paint: (i: number) => Canvas): [string, Canvas][] => Array.from({ length: 8 }, (_, i) => [`s${i}`, paint(i)]);
