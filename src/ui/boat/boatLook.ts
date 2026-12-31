// What a boat wears, read from a save. No painting here, so the title can ask without downloading the painters.
import { state, type BoatCosmetics, type GameState } from '../../state/GameState';

export interface BoatLook {
  level: number; // 1-6 (BOATS index + 1)
  cosmetics: BoatCosmetics;
  stickers: number[]; // RIVALS indices to show on the cooler
  /** Hand-painted pictures as the save keeps them (systems/BoatPaint.ts), or null for bare. */
  hullArt: string | null;
  flag: string | null;
  /** A gilded rail, whatever is painted below it. */
  trim?: boolean;
}

/** A save's boat at a level, wearing everything its owner gave it. */
export function boatLookOf(s: Pick<GameState, 'boatLevel' | 'boatCosmetics' | 'rivalsPassed' | 'boatArt' | 'flag' | 'keepsakes'>, level = s.boatLevel): BoatLook {
  return { level, cosmetics: s.boatCosmetics, stickers: [...s.rivalsPassed], hullArt: s.boatArt[level] ?? null, flag: s.flag, trim: s.keepsakes.trim };
}
/** The look of the player's current boat, from state. */
export const currentBoatLook = (): BoatLook => boatLookOf(state);
