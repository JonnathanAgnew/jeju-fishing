// Which guest the selected fish belongs to, so the grill can light their ticket and spotlight them.
import type { GrillSlot } from './GrillMinigame';

export type TicketLight = 'lit' | 'dim' | 'plain';

/** The seat whose fish is selected, or null when nothing on the grill is. */
export function litSeat(slots: readonly Pick<GrillSlot, 'fish' | 'seat'>[], selected: number): number | null {
  const slot = slots[selected];
  return slot?.fish && slot.seat >= 0 ? slot.seat : null;
}

/** How seat `seat`'s ticket looks while `lit` is lit. */
export const ticketLight = (seat: number, lit: number | null): TicketLight => (lit === null ? 'plain' : seat === lit ? 'lit' : 'dim');

/** The slot cooking for `seat`, or -1: what clicking that guest or their ticket selects. */
export const slotForSeat = (slots: readonly Pick<GrillSlot, 'fish' | 'seat'>[], seat: number): number => slots.findIndex((s) => s.fish !== null && s.seat === seat);
