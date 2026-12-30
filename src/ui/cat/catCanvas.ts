// Cats, and any other small Graphics painter, on plain canvases: for the 3D sets and the story scenes' props.
import type Phaser from 'phaser';
import type { CatCosmetics } from '../../config/catCosmeticsData';
import { drawCat } from '../shop/catStyle';
import { drawCatPose, restCat, type CatPoseState } from '../shop/harborArt';
import { QUEEN, type CatView } from './paintCat';

/**
 * Run one of the game's Graphics painters on a plain canvas (fillStyle + fillRect painters only, which
 * is how all the small sprites are drawn), at `density` pixels per world unit.
 */
export function paintCanvas(w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void, density = 1): HTMLCanvasElement {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  canvas.width = w * density; canvas.height = h * density;
  ctx.imageSmoothingEnabled = false;
  ctx.scale(density, density);
  const g = {
    fillStyle(c: number, a = 1) { ctx.fillStyle = `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`; return g; },
    fillRect(x: number, y: number, rw: number, rh: number) { ctx.fillRect(x, y, rw, rh); return g; },
  };
  draw(g as unknown as Phaser.GameObjects.Graphics);
  return canvas;
}

/** Room for the biggest, fluffiest cat with its tail out, in world units; the paws stand on the bottom row. */
export const CAT_W = 40, CAT_H = 28;
/** Pixels per world unit of the cat canvases: a Billboard of one wants its scale divided by this. */
export const CAT_DENSITY = 2;
/** The player's customized cat in a pose, standing in the middle of its canvas and facing right. */
export const playerCat = (look: CatCosmetics, st: Partial<CatPoseState> = {}): HTMLCanvasElement =>
  paintCanvas(CAT_W, CAT_H, (g) => { drawCatPose(g, look, CAT_W / 2 - restCat(look, st.pose ?? 'sit').left, CAT_H, { pose: 'sit', blink: false, happy: false, mouth: false, step: false, t: 0, ...st }); }, CAT_DENSITY);
/** The black queen on the same canvas. */
export const queenCat = (view: Partial<CatView> = {}): HTMLCanvasElement => paintCanvas(CAT_W, CAT_H, (g) => { drawCat(g, QUEEN, view, CAT_W / 2, CAT_H); }, CAT_DENSITY);
