// What volleyball adds to the Harbor: a small counter for the champions' cup, and the banner that flies on a tournament
// day. Painted at two pixels per world unit, and shared by the 2D dock and the 3D set.
import type Phaser from 'phaser';
import { isCupDay } from '../../systems/VolleyballCup';
import { addHiResTexture } from '../hires';
import { canvasOf, D } from '../paint/pixels';
import { ballIcon, trophyCanvas, TROPHY } from './ballArt';

/** What the Harbor shows today. `titles` 0 leaves the counter out. */
export interface HarborCup { titles: number; banner: boolean; /** Hung lower, clear of the boathouse window. */ low?: boolean }
export const harborCup = (s: { day: number; volleyball: { titles: number }; oldBox?: string }): HarborCup => ({ titles: s.volleyball.titles, banner: isCupDay(s.day), low: s.oldBox === 'sailed' });

/** World units. The counter's bottom middle stands on the 2D dock at `x`, `y`. */
export const COUNTER_AT = { x: 222, y: 176, w: 22, h: 22 };
/** How tall the 3D set's counter is with its cup: there it stands behind the cats. */
export const COUNTER_TALL = 31;
/** Top middle of the banner on the 2D dock, and where its top hangs when low. */
export const BANNER_AT = { x: 239, y: 106, low: 133, w: 92, h: 26 };

/** The cup on its counter. */
export function counterCanvas(titles: number, tall = COUNTER_AT.h): HTMLCanvasElement {
  return canvasOf(COUNTER_AT.w, tall, (ctx) => {
    const w = COUNTER_AT.w * D, h = tall * D, top = TROPHY.h - 1, px = (c: string, x: number, y: number, ww: number, hh: number) => { ctx.fillStyle = c; ctx.fillRect(x, y, ww, hh); };
    px('#241822', 0, top, w, 7); px('#e8b474', 1, top + 1, w - 2, 2); px('#b87e4c', 1, top + 3, w - 2, 3);
    px('#241822', 3, top + 7, w - 6, h - top - 7); px('#8a5a3c', 4, top + 7, w - 8, h - top - 8);
    for (let x = 4; x < w - 4; x += 9) px('#6a4232', x, top + 7, 1, h - top - 8);
    px('#55341f', 4, top + 7, w - 8, 2);
    ctx.drawImage(trophyCanvas(titles), (w - TROPHY.w) / 2, 0);
  });
}

const TEXT = ['BEACH VOLLEY', 'CUP TODAY'];
/** Three by five letters, one row of bits a line. */
const LETTERS: Record<string, number[]> = {
  A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], H: [5, 5, 7, 5, 5], L: [4, 4, 4, 4, 7],
  O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], Y: [5, 5, 2, 2, 2], ' ': [0, 0, 0, 0, 0],
};
/** A cloth banner on a rope, with a ball at each end and a scalloped hem. */
export function bannerCanvas(): HTMLCanvasElement {
  return canvasOf(BANNER_AT.w, BANNER_AT.h, (ctx) => {
    const w = BANNER_AT.w * D, h = BANNER_AT.h * D, px = (c: string, x: number, y: number, ww = 1, hh = 1) => { ctx.fillStyle = c; ctx.fillRect(x, y, ww, hh); };
    for (let x = 0; x < w; x++) {
      const sag = Math.round(Math.sin((x / w) * Math.PI) * 5), hem = h - 11 + sag + Math.round(Math.abs(Math.sin((x / 23) * Math.PI)) * 5), fold = Math.sin(x * 0.11) > 0.72;
      px('#5a3a2a', x, sag, 1, 2);
      if (x < 6 || x >= w - 6) continue;
      px('#241822', x, sag + 2, 1, hem - sag - 1);
      if (x === 6 || x === w - 7) continue;
      px(fold ? '#e2584e' : '#ff7a62', x, sag + 3, 1, hem - sag - 3);
      px(fold ? '#e8d4b0' : '#fff2d4', x, sag + 3, 1, 2); px(fold ? '#e8d4b0' : '#fff2d4', x, hem - 3, 1, 2);
    }
    const k = 2;
    TEXT.forEach((line, row) => {
      const left = Math.round((w - (line.length * 4 - 1) * k) / 2);
      [...line].forEach((ch, i) => LETTERS[ch].forEach((bits, y) => { for (let x = 0; x < 3; x++) if (bits & (4 >> x)) { const at = left + (i * 4 + x) * k, sag = Math.round(Math.sin((at / w) * Math.PI) * 5); px('#7a2438', at, 9 + row * 14 + y * k + sag + 1, k, k); px('#fffaf0', at, 8 + row * 14 + y * k + sag, k, k); } }));
    });
    for (const x of [13, w - 37]) ctx.drawImage(ballIcon(0), x, 12);
  });
}

const CUP_KEY = 'harbor-dock-cup';
const BANNER_KEY = 'harbor-dock-banner';

/** Stands the cup on the 2D dock, and hangs the banner in front of the lanterns and gulls (depth 3) but behind the cats (3.1). */
export function placeHarborCup(scene: Phaser.Scene, { titles, banner, low }: HarborCup): void {
  if (titles) {
    addHiResTexture(scene, CUP_KEY, counterCanvas(titles));
    scene.add.image(COUNTER_AT.x, COUNTER_AT.y, CUP_KEY).setOrigin(0.5, 1).setDepth(2.7);
  }
  if (banner) {
    if (!scene.textures.exists(BANNER_KEY)) addHiResTexture(scene, BANNER_KEY, bannerCanvas());
    scene.add.image(BANNER_AT.x, low ? BANNER_AT.low : BANNER_AT.y, BANNER_KEY).setOrigin(0.5, 0).setDepth(3.05);
  }
}
