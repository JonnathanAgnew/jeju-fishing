// The line you steer in a catch fight: acceleration, top speed, braking and the walls of the bar.
import { MINIGAME } from '../config/fishData';

export interface Needle { x: number; v: number; }

export interface NeedleInput {
  left: boolean;
  right: boolean;
  /** Where the mouse is along the bar (px), or null while the keyboard steers. */
  target: number | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * One frame of steering. `speed` is the rod's fightSpeed; `kick` is the shake's push (px/s^2). With no key held the
 * brakes rise with the rod as well, so a faster line stops in the same distance.
 */
export function stepNeedle(n: Needle, input: NeedleInput, dt: number, speed: number, kick = 0, width = MINIGAME.barWidth): void {
  const accel = MINIGAME.needleAccel * speed, top = MINIGAME.needleMaxSpeed * speed;
  const keys = input.left !== input.right;
  if (!keys && input.target !== null) {
    const chase = MINIGAME.pointerMaxSpeed * speed, pull = MINIGAME.pointerAccel * speed;
    const want = clamp((input.target - n.x) * MINIGAME.pointerGain * speed, -chase, chase);
    n.v += (kick + clamp((want - n.v) / Math.max(dt, 1e-3), -pull, pull)) * dt;
  } else {
    n.v += (kick + (keys ? (input.right ? accel : -accel) : 0)) * dt;
    n.v -= n.v * Math.min(1, MINIGAME.needleDamping * (keys ? 1 : speed) * dt);
  }
  n.v = clamp(n.v, -top, top);
  n.x += n.v * dt;
  if (n.x < 0 || n.x > width) { n.x = clamp(n.x, 0, width); n.v = 0; }
}
