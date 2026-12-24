// The serving window's glass, shut while the bread is baking. It slides up into the wall when service opens. Guests wait
// behind it, so it's drawn by Phaser in 3D and 2D Lite alike.
import Phaser from 'phaser';
import { Px, texture } from '../hallabong/px';
import { WINDOW } from './layout';
import { pixelText } from './truckArt';

/** Its bottom rail comes down over the ledge, so the waiting guests' feet stay behind it. */
const H = WINDOW.h + 6;

function paint(): Px {
  const w = WINDOW.w, h = H, p = new Px(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const shine = (x + y * 0.8) % 152;
    p.set(x, y, 0xcfeaf6, shine < 16 ? 0.24 : shine > 22 && shine < 27 ? 0.18 : 0.09);
  }
  const bar = (x: number, y: number, bw: number, bh: number) => { p.rect(x, y, bw, bh, 0x8a96a2); p.rect(x, y, bw, 1, 0xe4ecf0); p.rect(x, y, 1, bh, 0xc8d4dc); p.rect(x, y + bh - 1, bw, 1, 0x3c4854); };
  bar(0, h - 10, w, 10);
  for (const x of [0, 154, 298, w - 4]) bar(x, 0, 4, h - 10);
  // The sign hangs between the first two guests.
  const sx = 119, sy = 47;
  p.rect(sx + 37, sy - 7, 1, 7, 0x3a2414);
  p.rect(sx, sy, 75, 23, 0x3a2414); p.rect(sx + 1, sy + 1, 73, 21, 0x8a5a30); p.rect(sx + 3, sy + 3, 69, 17, 0x241a20);
  pixelText(p, sx + 16, sy + 5, 'FRESH BREAD', 0xffd84a, 0xffb020);
  pixelText(p, sx + 30, sy + 13, 'SOON', 0x8ae8ff, 0x2a9ac0);
  return p;
}

export class WindowSash {
  private img: Phaser.GameObjects.Image;
  constructor(scene: Phaser.Scene) {
    this.img = scene.add.image(WINDOW.x, WINDOW.y, texture(scene, 'truck-sash', paint)).setOrigin(0).setDepth(3);
  }
  /** 1 is shut, 0 is open. What has slid past the window's top is cropped away. */
  shut(k: number): void {
    const up = Math.round((1 - k) * H);
    this.img.setVisible(up < H).setY(WINDOW.y - up).setCrop(0, up, WINDOW.w, H - up);
  }
}
