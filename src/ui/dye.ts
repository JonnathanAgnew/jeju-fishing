// Colored copies of pale textures. Phaser's Canvas renderer ignores tints, so without WebGL anything whose color means
// something (how brown the bread is, whose guest is lit) has to be drawn in that color.
import type Phaser from 'phaser';

/** The key of `key` multiplied by `color`, drawn the first time it is asked for. For textures of a single frame. */
export function dyed(scene: Phaser.Scene, key: string, color: number): string {
  const name = `${key}-dyed-${color.toString(16)}`;
  if (scene.textures.exists(name)) return name;
  const src = scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
  const tex = scene.textures.createCanvas(name, src.width, src.height)!, ctx = tex.getContext();
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  ctx.fillRect(0, 0, src.width, src.height);
  ctx.globalCompositeOperation = 'destination-in'; // the fill covered the see-through pixels too
  ctx.drawImage(src, 0, 0);
  tex.refresh();
  return name;
}
