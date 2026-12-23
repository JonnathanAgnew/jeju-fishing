// The three-board surfboard rack (v0.8): keep, rename and show off finished boards. Every call saves.
import { BOARD_NAME_MAX, RACK_SLOTS, state, type CustomSurfboardData, type SurfboardDesign } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { designKey } from '../ui/surf/boardArt';

const same = (a: SurfboardDesign, b: SurfboardDesign): boolean => designKey(a) === designKey(b);
const cleanName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, BOARD_NAME_MAX);

export const rackBoard = (slot: number): CustomSurfboardData | null => state.savedSurfboards[slot] ?? null;

/** Put a board on a slot, replacing what was there. */
export function saveBoardToRack(slot: number, design: SurfboardDesign, name = ''): void {
  if (slot < 0 || slot >= RACK_SLOTS) return;
  state.savedSurfboards[slot] = { name: cleanName(name) || `Board ${slot + 1}`, design: { ...design }, day: state.day };
  SaveSystem.save();
}

/** Returns the name that was kept (a blank name changes nothing). */
export function renameRackBoard(slot: number, name: string): string {
  const b = rackBoard(slot);
  if (!b) return '';
  const next = cleanName(name);
  if (next) { b.name = next; SaveSystem.save(); }
  return b.name;
}

/** The showcase board stands on the Harbor pier (over the shop sign in 2D Lite) and beside the Beach Grill. */
export function showcaseRackBoard(slot: number): void {
  const b = rackBoard(slot);
  if (!b) return;
  state.lastSurfboard = { ...b.design };
  SaveSystem.save();
}
export const isShowcased = (slot: number): boolean => {
  const b = rackBoard(slot);
  return !!b && !!state.lastSurfboard && same(b.design, state.lastSurfboard);
};

/** The latest board, if it isn't on the rack yet (an empty slot can offer to keep it). */
export function unrackedBoard(): SurfboardDesign | null {
  const last = state.lastSurfboard;
  return last && !state.savedSurfboards.some((b) => b && same(b.design, last)) ? last : null;
}
