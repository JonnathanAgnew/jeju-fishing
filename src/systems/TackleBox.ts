// The rules of the old box by the dock: when it opens, and what sailing changes (nothing but where Continue picks up).
import { OLD_BOX } from '../config/oldBoxData';
import { RIVALS } from '../config/rivalData';
import type { GameState } from '../state/GameState';

/** Everything the box waits for, as of right now. */
export const boxReady = (s: GameState): boolean => s.truckOwned && s.sushiOwned
  && s.boatLevel >= OLD_BOX.boatLevel && s.rodLevel >= OLD_BOX.rodLevel
  && RIVALS.every((_, i) => s.rivalsPassed.includes(i))
  && s.rating >= OLD_BOX.rating;

/** Runs on every visit to the Harbor. Once open, the box stays open whatever happens to the rating. */
export function checkBox(s: GameState): void {
  if (s.oldBox === 'shut' && boxReady(s)) s.oldBox = 'open';
}

export const boxOpen = (s: GameState): boolean => s.oldBox !== 'shut';

/** Casting off. Continue goes back to the Harbor until the crossing is over, so quitting partway finds the open box. */
export function castOff(s: GameState): void { s.resumeAt = 'harbor'; }

/** Stepping ashore at the far end. */
export function goAshore(s: GameState): void {
  s.oldBox = 'sailed';
  s.resumeAt = 'shore';
}
