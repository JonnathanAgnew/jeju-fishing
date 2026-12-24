// Names for tonight's guests, shared by the Beach Grill and the Food Truck.
import { GUEST_NAMES } from '../config/guestNames';

/** One name per guest, in line order. Nobody shares a name until every name is in use. */
export function guestNames(count: number, rng: () => number = Math.random): string[] {
  const names = [...GUEST_NAMES];
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  return Array.from({ length: count }, (_, i) => names[i % names.length]);
}
