// The derby's camera: a real pinhole view of the bay, so rings, swell and flights share one
// perspective. World metres: X out along the casting line, Z away from the viewer, Y up.
export const W = 480, H = 270, HORIZON = 74;
export const F = 260, AXIS = 275; // focal length and the optical axis on screen
export const YAW = 0.438;
const C = Math.cos(YAW), S = Math.sin(YAW);
export const D0 = 29.2, X0 = -16.5; // the angler's spot in camera space
export const CAM_H = 15.2;
export const DECK = 2; // pier deck above the water

/** World to screen. `s` is pixels per metre there. */
export function project(x: number, z: number, y = 0): { x: number; y: number; s: number } {
  const s = F / Math.max(4, D0 + x * S + z * C);
  return { x: AXIS + (X0 + x * C - z * S) * s, y: HORIZON + (CAM_H - y) * s, s };
}
/** Screen to world on a level plane (default: the water). */
export function unproject(sx: number, sy: number, y = 0): { x: number; z: number; depth: number } {
  const depth = (F * (CAM_H - y)) / Math.max(0.5, sy - HORIZON);
  const cx = ((sx - AXIS) * depth) / F - X0, d = depth - D0;
  return { x: cx * C + d * S, z: d * C - cx * S, depth };
}
/** A direction on the water, as a unit vector on screen near a spot. */
export function screenDir(angle: number, x = 28, z = 0): { x: number; y: number } {
  const a = project(x, z), b = project(x + Math.cos(angle), z + Math.sin(angle)), d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
}
