// High-resolution sprites on the game's 480x270 layout. The canvas is 960x540, so a texture painted at
// SPRITE_DENSITY pixels per world unit is drawn 1:1 on screen.
import type Phaser from 'phaser';
import { RENDER_ZOOM } from '../config/gameConfig';

/** Phaser.CANVAS. The painters that share this file also run where Phaser isn't loaded. */
const CANVAS = 1;

/** Texture pixels per world unit for the detailed (32-bit) sprites. */
export const SPRITE_DENSITY = RENDER_ZOOM;

/**
 * Register a canvas painted at `density` px per world unit as a texture that still measures its world size:
 * width, height, displayWidth, origin and scale all behave as if it were the old low-res sprite, so
 * callers need no changes, and setCrop takes world units. Code that reads the source canvas (getSourceImage, getBase64)
 * sees the full-resolution pixels.
 */
export function addHiResTexture(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement, density = SPRITE_DENSITY): Phaser.Textures.CanvasTexture {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const t = scene.textures.addCanvas(key, canvas)!;
  worldSize(scene, t.get(), density);
  return t;
}

/** The same for a sheet of equal cells, `w` by `h` in world units: frame 0 is the top left one, and they count along each row. */
export function addHiResSheet(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement, w: number, h: number, density = SPRITE_DENSITY): Phaser.Textures.CanvasTexture {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const t = scene.textures.addCanvas(key, canvas)!, cw = w * density, ch = h * density, cols = Math.floor(canvas.width / cw);
  for (let i = 0; i < cols * Math.floor(canvas.height / ch); i++) worldSize(scene, t.add(i, 0, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch)!, density);
  return t;
}

/** Make a frame measure its world size instead of its pixels. */
function worldSize(scene: Phaser.Scene, f: Phaser.Textures.Frame, density: number): void {
  f.width = f.cutWidth / density; f.height = f.cutHeight / density;
  // WebGL draws the cut size as is, over UVs already worked out from the real size. The Canvas renderer reads the
  // cut size as source pixels, and divides it by the source's resolution to get the size on screen.
  if (scene.sys.renderer.type === CANVAS) f.source.resolution = density;
  else { f.cutWidth = f.width; f.cutHeight = f.height; }
  Object.assign((f as unknown as { data: { sourceSize: object } }).data.sourceSize, { w: f.width, h: f.height }); // realWidth, realHeight
  f.halfWidth = f.width / 2; f.halfHeight = f.height / 2;
  f.centerX = f.width / 2; f.centerY = f.height / 2;
  f.setCropUVs = (crop, x, y, w, h, flipX, flipY) => cropFrame(f, density, crop as Crop, { x, y, w, h }, flipX, flipY);
}

interface Crop { x: number; y: number; width: number; height: number; u0: number; v0: number; u1: number; v1: number; cx: number; cy: number; cw: number; ch: number; flipX: boolean; flipY: boolean }
/** Phaser's own setCropUVs takes the cut for source pixels: on a dense texture it shows a piece from the top left corner, stretched. */
function cropFrame(f: Phaser.Textures.Frame, density: number, crop: Crop, at: { x: number; y: number; w: number; h: number }, flipX: boolean, flipY: boolean): object {
  const within = (v: number, top: number) => Math.min(top, Math.max(0, v));
  const x = within(at.x, f.width), y = within(at.y, f.height), width = within(at.w, f.width - x), height = within(at.h, f.height - y);
  const cx = f.cutX + (flipX ? f.width - x - width : x) * density, cy = f.cutY + (flipY ? f.height - y - height : y) * density, cw = width * density, ch = height * density;
  const { width: tw, height: th } = f.source;
  return Object.assign(crop, { x, y, width, height, cx, cy, cw, ch, u0: cx / tw, v0: cy / th, u1: (cx + cw) / tw, v1: (cy + ch) / th, flipX, flipY });
}
