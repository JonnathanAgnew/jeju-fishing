// The cat's yarn ball in the air and on the planks: a light ball that arcs, bounces and rolls, and that the pier's ends turn back.
// World px and seconds, no drawing. What the cat makes of it is in CatChase.ts.
import { FETCH } from '../config/catCareData';

export interface Ball {
  x: number;
  /** Height of its underside over the planks. */
  h: number;
  vx: number;
  /** Upward speed. */
  vh: number;
  /** Times it has met the planks since the throw. */
  bounces: number;
  /** How far it has turned, in radians. */
  turn: number;
}
export type Throw = Pick<Ball, 'vx' | 'vh'>;

const between = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Where its middle can be, between the ends of the pier. */
export const keepOn = (x: number, strip: { x0: number; x1: number }): number => between(x, strip.x0 + FETCH.radius, strip.x1 - FETCH.radius);
export const resting = (b: Ball): boolean => b.h === 0 && b.vh === 0 && b.vx === 0;

/** Move it on by `dt`. Returns how hard it met the planks, 0 for not at all. */
export function stepBall(b: Ball, strip: { x0: number; x1: number }, dt: number): number {
  let hit = 0;
  const x = b.x + b.vx * dt, on = keepOn(x, strip);
  b.turn += (b.vx * dt) / FETCH.radius;
  if (on !== x) b.vx *= -FETCH.edge;
  b.x = on;
  if (b.h > 0 || b.vh !== 0) {
    b.vh -= FETCH.gravity * dt;
    b.h += b.vh * dt;
    if (b.h > 0) return 0;
    hit = -b.vh;
    b.h = 0;
    b.bounces += 1;
    b.vx *= FETCH.grip;
    b.vh = hit * FETCH.bounce > FETCH.lowHop ? hit * FETCH.bounce : 0;
  } else b.vx -= Math.sign(b.vx) * Math.min(Math.abs(b.vx), FETCH.drag * dt);
  return hit;
}

/** The lob that first comes down at `to`. Longer ones stay up longer. */
export function lobTo(from: Pick<Ball, 'x' | 'h'>, to: number): Throw {
  const [quick, slow] = FETCH.lobSec, d = to - from.x, sec = between(quick + Math.abs(d) / FETCH.lobPace, quick, slow);
  return { vx: d / sec, vh: (FETCH.gravity * sec) / 2 - from.h / sec };
}

/** A flick of the hand as a throw, kept gentle enough to stay in the picture. */
export function flick(v: Throw, h: number): Throw {
  return { vx: between(v.vx, -FETCH.topSpeed, FETCH.topSpeed), vh: between(v.vh, -FETCH.topSpeed, Math.sqrt(2 * FETCH.gravity * Math.max(0, FETCH.ceiling - h))) };
}
