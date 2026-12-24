// High-resolution sprites on the game's 480x270 layout. The canvas is 960x540, so a texture painted at
// SPRITE_DENSITY pixels per world unit is drawn 1:1 on screen.
import Phaser from 'phaser';
import { RENDER_ZOOM } from '../config/gameConfig';

/** Texture pixels per world unit for the detailed (32-bit) sprites. */
export const SPRITE_DENSITY = RENDER_ZOOM;

/**
 * Register a canvas painted at `density` px per world unit as a texture that still measures its world size:
 * width, height, displayWidth, origin and scale all behave as if it were the old low-res sprite, so
 * callers need no changes. Such textures can't be cropped (setCrop), and code that reads the source
 * canvas (getSourceImage, getBase64) sees the full-resolution pixels.
 */
export function addHiResTexture(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement, density = SPRITE_DENSITY): Phaser.Textures.CanvasTexture {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const t = scene.textures.addCanvas(key, canvas)!;
  const f = t.get();
  f.width = canvas.width / density; f.height = canvas.height / density;
  // WebGL draws the cut size as is, over UVs already worked out from the real size. The Canvas renderer reads the
  // cut size as source pixels, and divides it by the source's resolution to get the size on screen.
  if (scene.sys.renderer.type === Phaser.CANVAS) f.source.resolution = density;
  else { f.cutWidth = f.width; f.cutHeight = f.height; }
  Object.assign((f as unknown as { data: { sourceSize: object } }).data.sourceSize, { w: f.width, h: f.height }); // realWidth, realHeight
  f.halfWidth = f.width / 2; f.halfHeight = f.height / 2;
  f.centerX = f.width / 2; f.centerY = f.height / 2;
  return t;
}
