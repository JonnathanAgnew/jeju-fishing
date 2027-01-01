import Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import { addHiResTexture } from '../src/ui/hires';

/** Register a 64x32 canvas at 2 px per world unit the way a scene on `renderer` would, on a real Phaser frame. */
function register(renderer: number): Phaser.Textures.Frame {
  const canvas = { width: 64, height: 32 } as HTMLCanvasElement;
  const texture = { source: [{ ...canvas, resolution: 1, scaleMode: 1 }], customData: {} } as unknown as Phaser.Textures.Texture;
  const frame = new Phaser.Textures.Frame(texture, '__BASE', 0, 0, 0, 64, 32);
  const scene = { sys: { renderer: { type: renderer } }, textures: { exists: () => false, addCanvas: () => ({ get: () => frame }) } };
  addHiResTexture(scene as unknown as Phaser.Scene, 'fish', canvas, 2);
  return frame;
}

describe('high-res sprites', () => {
  it.each([['WebGL', Phaser.WEBGL], ['Canvas', Phaser.CANVAS]])('measure their world size on %s', (_, renderer) => {
    const f = register(renderer);
    expect([f.width, f.height, f.realWidth, f.realHeight, f.centerX, f.centerY]).toEqual([32, 16, 32, 16, 16, 8]);
  });

  it('show the whole picture without WebGL', () => {
    const f = register(Phaser.CANVAS);
    const why = "ROOT CAUSE: Phaser's Canvas renderer copies cutWidth x cutHeight source pixels, so a halved cut shows a quarter of the sprite. FIX: keep the full cut and set source.resolution.";
    expect([f.cutWidth, f.cutHeight], why).toEqual([64, 32]);
    expect([f.cutWidth / f.source.resolution, f.cutHeight / f.source.resolution], why).toEqual([32, 16]);
  });

  it('are drawn at world size on WebGL, which ignores the resolution', () => {
    const f = register(Phaser.WEBGL);
    expect([f.cutWidth, f.cutHeight]).toEqual([32, 16]);
    expect([f.u0, f.v0, f.u1, f.v1]).toEqual([0, 0, 1, 1]);
  });

  it.each([['WebGL', Phaser.WEBGL], ['Canvas', Phaser.CANVAS]])('can be cropped in world units on %s', (_, renderer) => {
    const f = register(renderer), why = 'ROOT CAUSE: Phaser takes the crop for source pixels, so a cropped sprite shows its top left quarter. FIX: cropFrame() in src/ui/hires.ts.';
    const crop = f.setCropUVs({}, 0, 0, 32, 8, false, false) as Record<string, number>;
    expect([crop.width, crop.height, crop.u0, crop.v0, crop.u1, crop.v1], why).toEqual([32, 8, 0, 0, 1, 0.5]);
    expect([crop.cw, crop.ch], why).toEqual([64, 16]);
    const flipped = f.setCropUVs({}, 0, 0, 8, 16, true, false) as Record<string, number>;
    expect([flipped.u0, flipped.u1], why).toEqual([0.75, 1]);
  });
});
