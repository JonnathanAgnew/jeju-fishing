// Where a regular's speech bubble sits, in world px, and how a tip that pops up by a guest keeps clear of it. Guests
// stand at x 84, 240 and 396 at all three locations, and the bubble fills the space between two of them.
export type Seat = 0 | 1 | 2;
const WIDTH = 116;
const LEFT: Record<Seat, number> = { 0: 104, 1: 104, 2: 260 };

/** The left and right edge of the bubble of the guest at `seat`. */
export const bubbleSpan = (seat: Seat): [number, number] => [LEFT[seat], LEFT[seat] + WIDTH];

/** The middle for something `w` wide that wants to be at `x`, moved aside if the bubble at `seat` would cover it. */
export function besideBubble(seat: Seat | null, x: number, w: number): number {
  if (seat === null) return x;
  const [left, right] = bubbleSpan(seat);
  if (x + w / 2 <= left || x - w / 2 >= right) return x;
  return x < (left + right) / 2 ? left - w / 2 : right + w / 2;
}
