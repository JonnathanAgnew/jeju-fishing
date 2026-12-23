// A small glass of fresh juice in the color of its fruit, with a slice on the rim. The Beach Grill uses it
// for the tip pop-up and the HUD pill.
import Phaser from 'phaser';
import { fruitById } from '../../config/fruitStandData';
import { lerpRGB, rgb } from '../art';
import { Px, texture } from './px';

/** 15x17 texture, painted once per fruit. */
export function ensureJuiceIcon(scene: Phaser.Scene, fruit: string): string {
  const f = fruitById(fruit);
  return texture(scene, `juice-icon-${f.id}`, () => {
    const p = new Px(15, 17), tint = rgb(f.tint);
    for (let y = 5; y <= 15; y++) {
      const hw = 4.6 - (y - 5) * 0.12, deep = (y - 5) / 10;
      for (let x = Math.ceil(5 - hw); x <= 5 + hw; x++) p.set(x, y, y === 5 ? lerpRGB(tint, [255, 255, 255], 0.65) : lerpRGB(lerpRGB(tint, [255, 255, 255], 0.25), lerpRGB(tint, [70, 20, 30], 0.25), deep));
    }
    p.rect(2, 7, 1, 6, 0xffffff, 0.8); p.rect(5, 7, 3, 3, 0xffffff, 0.6);
    p.rect(1, 4, 9, 1, 0xf2fffc);
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const d = Math.hypot(x, y);
      if (d <= 3.3) p.set(10 + x, 4 + y, d > 2.4 ? f.skin : d < 1 ? lerpRGB(rgb(f.flesh), [255, 255, 255], 0.5) : f.flesh);
    }
    p.outline(0x3a1a14);
    return p;
  });
}
