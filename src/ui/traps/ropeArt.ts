// The rope: the player's real tension gauge. Slack, it is fat, tan and lazy, hanging in curves; as the
// winch loads it, it straightens, thins, hums side to side, shifts from hemp through orange to red,
// throws off water, and starts popping strands. When it parts, both ends whip.
import type Phaser from 'phaser';
import { HAUL } from '../../config/trapData';
import { lerpRGB, rgb } from '../art';
import { SEA } from './dawnArt';

const HEMP = rgb(0xe2c184), WARM = rgb(0xf3a03c), RED = rgb(0xff4a30), WHITE = rgb(0xffe9c0), WATER = rgb(0x2f7f88), INK = rgb(0x1c1826);
const hex = (c: [number, number, number]) => (c[0] << 16) | (c[1] << 8) | c[2];

export function ropeColor(t: number): [number, number, number] {
  const a = HAUL.sweet[0], b = HAUL.danger;
  if (t < a) return HEMP;
  return t < b ? lerpRGB(HEMP, WARM, (t - a) / (b - a)) : lerpRGB(WARM, RED, Math.min(1, (t - b) / 0.08));
}

export interface RopeState {
  x0: number; y0: number; // top (the trolley block)
  x1: number; y1: number; // bottom (the pot's bridle)
  tension: number;
  time: number;
  travel: number; // rope wound in so far, in px: slides the lay of the strands
  still?: boolean; // reduced motion: colour and shape only, no hum
}

/** Sideways offset of the rope at f (0 top - 1 bottom). */
function bend(s: RopeState, f: number): number {
  const len = s.y1 - s.y0;
  const slack = Math.max(0, 1 - s.tension / 0.42);
  const lazy = Math.sin(f * Math.PI) * Math.sin(f * 7 + 0.6 + s.time * 0.8) * Math.min(9, len * 0.07) * slack * slack;
  if (s.still || s.tension < 0.35) return lazy;
  // A standing wave that quickens and widens with the load.
  const amp = Math.max(0, s.tension - 0.4) * 1.1 + (s.tension > HAUL.danger ? 0.45 : 0);
  return lazy + Math.sin(f * Math.PI * 5) * Math.sin(s.time * (38 + s.tension * 60)) * amp;
}

export function drawRope(g: Phaser.GameObjects.Graphics, s: RopeState): void {
  const len = Math.max(1, s.y1 - s.y0);
  const width = s.tension < 0.45 ? 3 : s.tension < HAUL.danger ? 2.5 : 2;
  const col = ropeColor(s.tension);
  const hot = s.tension > HAUL.danger;
  const flash = hot && !s.still && Math.floor(s.time * 14) % 2 === 0;
  for (let y = 0; y < len; y++) {
    const f = y / len;
    const x = Math.round((s.x0 + (s.x1 - s.x0) * f + bend(s, f)) * 2) / 2 - width / 2;
    const wy = s.y0 + y;
    // Water cools the colour with depth, but a red rope stays red all the way down.
    const tint = wy > SEA ? Math.min(0.42, 0.12 + (wy - SEA) / 420) * (hot ? 0.35 : 1) : 0;
    const lay = ((Math.round(wy + s.travel) % 5) + 5) % 5; // twisted strands
    let c = lay === 0 ? lerpRGB(col, INK, 0.45) : lay === 1 ? lerpRGB(col, WHITE, flash ? 0.9 : 0.5) : col;
    if (tint) c = lerpRGB(c, WATER, tint);
    g.fillStyle(hex(lerpRGB(INK, WATER, tint * 0.8)), 0.9).fillRect(x - 0.5, wy, width + 1, 1);
    g.fillStyle(hex(c), 1).fillRect(x, wy, width, 1);
    if (lay === 2) g.fillStyle(hex(lerpRGB(c, INK, 0.3)), 1).fillRect(x + width - 1, wy, 1, 1);
  }
  if (!hot) return;
  // Popped strands curling off the rope, more of them the closer it is to parting.
  const n = 2 + Math.floor(((s.tension - HAUL.danger) / (1 - HAUL.danger)) * 7);
  for (let i = 0; i < n; i++) {
    const f = ((i * 0.37 + 0.13) % 0.92) + 0.04, side = i % 2 ? 1 : -1;
    const x = s.x0 + (s.x1 - s.x0) * f + bend(s, f), y = s.y0 + f * len;
    g.fillStyle(0xffd9a0, 1).fillRect(x + side * 2, y, 1, 1).fillRect(x + side * 3, y - 1, 1, 1).fillRect(x + side * 3.5, y - 2.5, 1, 1.5);
  }
}

/** The two loose ends just after a snap; u = seconds since it parted. */
export function drawSnappedRope(g: Phaser.GameObjects.Graphics, x: number, y0: number, breakY: number, potTop: number, u: number): void {
  const strand = (px: number, py: number, k: number) => {
    g.fillStyle(0x1c1826, 0.9).fillRect(px - 1.5, py, 3.5, 1);
    g.fillStyle(k % 4 === 0 ? 0x9a5a38 : k % 4 === 1 ? 0xffd9a0 : 0xe88a4a, 1).fillRect(px - 1, py, 2.5, 1);
  };
  // Top end: recoils up to the block, cracking like a whip.
  const topLen = Math.max(0, (breakY - y0) * (1 - u * 2.6));
  for (let k = 0; k < topLen; k++) { const f = k / topLen; strand(x + Math.sin(f * 9 - u * 34) * f * 13 * Math.min(1, u * 9), y0 + k, k); }
  // Bottom end: goes limp and folds down over the pot.
  const from = Math.min(potTop, breakY + u * 130);
  for (let y = from; y < potTop; y++) { const f = 1 - (y - from) / Math.max(1, potTop - from); strand(x + Math.sin(f * 7 + u * 5) * f * 10 * Math.min(1, u * 4), y, Math.round(y)); }
}
