// Life after sailing home. The rules only: every word and price a player sees lives with the ending's own files.

/** Today's card and the ones kept. `day` 0 means none has come yet. */
export interface PostcardState {
  day: number;
  wish: string | null;
  granted: boolean;
  album: { id: string; day: number }[];
}
export const emptyPostcards = (): PostcardState => ({ day: 0, wish: null, granted: false, album: [] });

/** Bought for looks only. */
export interface Keepsakes { trim: boolean; hat: boolean; lanterns: boolean }
export const emptyKeepsakes = (): Keepsakes => ({ trim: false, hat: false, lanterns: false });
