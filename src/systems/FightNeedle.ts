// The line you steer in a catch fight: acceleration, top speed, braking and the walls of the bar.
import { MINIGAME } from '../config/fishData';

export interface Needle { x: number; v: number; }

export interface NeedleInput {
  left: boolean;
  right: boolean;
  /** Where the mouse is along the bar (px), or null while the keyboard steers. */
  target: number | null;
  /** How far the stick is pushed, -1 (left) to 1. All the way pushes exactly as hard as a held key, so no device has an edge. */
  stick?: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * One frame of steering. `speed` is the rod's fightSpeed; `kick` is the shake's push (px/s^2). The less the player pushes,
 * the more the brakes rise with the rod as well, so a faster line stops in the same distance.
 */
export function stepNeedle(n: Needle, input: NeedleInput, dt: number, speed: number, kick = 0, width = MINIGAME.barWidth): void {
  const accel = MINIGAME.needleAccel * speed, top = MINIGAME.needleMaxSpeed * speed;
  const push = input.left !== input.right ? (input.right ? 1 : -1) : clamp(input.stick ?? 0, -1, 1);
  if (!push && input.target !== null) {
    const chase = MINIGAME.pointerMaxSpeed * speed, pull = MINIGAME.pointerAccel * speed;
    const want = clamp((input.target - n.x) * MINIGAME.pointerGain * speed, -chase, chase);
    n.v += (kick + clamp((want - n.v) / Math.max(dt, 1e-3), -pull, pull)) * dt;
  } else {
    n.v += (kick + accel * push) * dt;
    n.v -= n.v * Math.min(1, MINIGAME.needleDamping * (speed + (1 - speed) * Math.abs(push)) * dt);
  }
  n.v = clamp(n.v, -top, top);
  n.x += n.v * dt;
  if (n.x < 0 || n.x > width) { n.x = clamp(n.x, 0, width); n.v = 0; }
}
