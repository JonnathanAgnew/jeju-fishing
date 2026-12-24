// The old box at the end of the dock. It ships with the main game, so nothing here may say what is inside:
// that lives in endingData.ts, which only loads once the box is opened.
export const OLD_BOX = {
  /** The box opens at these levels, with every location owned and every rival passed. */
  boatLevel: 6,
  rodLevel: 6,
  rating: 4.5,
  /** What a click says while it is shut. */
  shutLine: 'Rusted shut. Something slides around inside.',
  /** Seconds the line stays up, and the box rattles. */
  lineSec: 3.2,
  rattleSec: 0.5,
};
