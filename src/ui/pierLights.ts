// Round paper lanterns strung along a pier, for the painted sets. The 3D ones hang from PaperString in render3d/kit3d.ts.
import Phaser from 'phaser';
import { PAPERS } from '../config/quietData';
import { state } from '../state/GameState';

export interface Strung { from: [number, number]; to: [number, number]; count: number; sag: number }

const mix = (a: number, b: number, k: number) => [16, 8, 0].reduce((c, s) => c | (Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s), 0);

/** One lantern hanging from (x, y). `k` is how brightly it burns, 0 to 1. */
function paper(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, k: number): void {
  const lit = mix(mix(color, 0x3a2438, 0.45), mix(color, 0xfff2c0, 0.42), k), side = mix(color, 0x5a2438, 0.38 - 0.2 * k);
  if (k > 0) for (const [r, a] of [[7, 0.07], [5, 0.12]] as const) g.fillStyle(mix(color, 0xffd890, 0.5), a * k).fillRect(x - r + 1, y + 5 - r + 2, r * 2 - 2, r * 2 - 4).fillRect(x - r + 2, y + 5 - r, r * 2 - 4, r * 2);
  g.fillStyle(0x2a1a22).fillRect(x - 1.5, y + 0.5, 3, 1).fillRect(x - 1.5, y + 8, 3, 1);
  g.fillStyle(side).fillRect(x - 3.5, y + 3, 7, 3.5).fillRect(x - 2.5, y + 1.5, 5, 6.5);
  g.fillStyle(lit).fillRect(x - 2.5, y + 3, 5, 3.5).fillRect(x - 1.5, y + 2, 3, 5.5);
  g.fillStyle(mix(lit, 0xffffff, 0.55 * k)).fillRect(x - 1, y + 3.5, 1.5, 2.5);
  g.fillStyle(side, 0.8).fillRect(x - 3, y + 4.5, 6, 0.5);
  g.fillStyle(0xd8a03c).fillRect(x - 0.5, y + 9, 1, 1.5);
}

/** Draw the strings into a Graphics that the caller clears. `t` in seconds sways them. */
export function paintPierLights(g: Phaser.GameObjects.Graphics, strings: Strung[], t: number, k = 1): void {
  let n = 0;
  for (const { from, to, count, sag } of strings) {
    const at = (u: number) => ({ x: from[0] + (to[0] - from[0]) * u, y: from[1] + (to[1] - from[1]) * u + Math.sin(u * Math.PI) * sag });
    const steps = Math.ceil(Math.abs(to[0] - from[0]) * 2);
    g.fillStyle(0x24161e);
    for (let i = 0; i <= steps; i++) { const p = at(i / steps); g.fillRect(Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2, 0.5, 0.5); }
    for (let i = 0; i < count; i++, n++) {
      const p = at((i + 0.5) / count);
      paper(g, Math.round((p.x + Math.sin(t * 1.4 + n * 1.7) * 0.6) * 2) / 2, Math.round(p.y * 2) / 2, PAPERS[n % PAPERS.length], k);
    }
  }
}

/** Hang the lanterns in a painted scene, on posts of their own, if the player has bought them. `posts` are [x, top, foot]. */
export function hangPierLights(scene: Phaser.Scene, strings: Strung[], posts: [number, number, number][] = [], depth = 0): void {
  if (!state.keepsakes.lanterns) return;
  const wood = scene.add.graphics().setDepth(depth), g = scene.add.graphics().setDepth(depth), still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const [x, top, foot] of posts) {
    wood.fillStyle(0x241620).fillRect(x - 2, top - 2, 5, foot - top + 2).fillStyle(0x6a4630).fillRect(x - 1, top - 1, 3, foot - top + 1).fillStyle(0x9a6c46).fillRect(x - 1, top - 1, 1, foot - top + 1);
  }
  let t = 0, step = -1;
  const tick = (_t: number, ms: number) => {
    t += Math.min(ms, 100) / 1000;
    if (Math.floor(t * 12) === step || (still && step >= 0)) return;
    step = Math.floor(t * 12);
    paintPierLights(g.clear(), strings, still ? 0 : t);
  };
  tick(0, 0);
  scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
  g.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick));
}
