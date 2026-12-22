// Harbor Special Orders: who asks, for what, and how much they pay.
import type { SpecialOrder } from '../state/GameState';

export const ORDERS_PER_DAY = 3;

/** Roll a fresh board for a day. Pure: reads nothing from the game state. */
export function rollOrders(day: number, rodLevel: number, boatLevel: number): SpecialOrder[] {
  void rodLevel; void boatLevel;
  return [{ id: `d${day}-0`, client: "Dockworkers' Lunch", speciesId: 'sardine', needed: 3, delivered: 0, reward: 36, completed: false }];
}
