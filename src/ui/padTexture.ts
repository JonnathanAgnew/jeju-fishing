// The gamepad's button pictures as textures, for prompts that Phaser draws.
import type Phaser from 'phaser';
import type { PadInput } from '../config/controlsData';
import { GLYPH, glyphArt } from './dom/padGlyphs';
import { glyphSet } from './padPrefs';

/** The texture of one button in the set the player picked. */
export function padTexture(scene: Phaser.Scene, b: PadInput): string {
  const set = glyphSet(), key = `pad-${set}-${b}`;
  if (scene.textures.exists(key)) return key;
  const c = Object.assign(document.createElement('canvas'), { width: GLYPH, height: GLYPH }), g = c.getContext('2d')!;
  glyphArt(b, set).forEach((row, y) => row.forEach((color, x) => { if (color) { g.fillStyle = color; g.fillRect(x, y, 1, 1); } }));
  scene.textures.addCanvas(key, c);
  return key;
}
