// Buying gear at the Harbor: the next boat, rod or grill in its ladder, and the juicer stand. The Food Truck and the
// restaurant are bought in FoodTruck.ts and SushiCounter.ts, crab pots in PierActivities.ts. Also the one line each Harbor
// card says about what its purchase brings, worked out from the numbers it sells.
import { DRINK_TIP } from '../config/barData';
import { JUICE_TIP } from '../config/cookingData';
import { SUSHI } from '../config/sushiData';
import { POT_HAULS } from '../config/trapData';
import { SMOOTHIE_STATION, TRUCK } from '../config/truckData';
import { BOATS, GRILL_UPGRADES, JUICER, RODS } from '../config/upgradeData';
import type { GameState } from '../state/GameState';
import { lootValue } from './TrapHaul';

export type GearKind = 'boat' | 'rod' | 'grill' | 'juicer';
export const GEAR_KINDS: GearKind[] = ['boat', 'rod', 'grill', 'juicer'];

/** What this kind sells next, or null when it's all owned. */
export function nextGear(s: GameState, kind: GearKind): { name: string; cost: number } | null {
  switch (kind) {
    case 'boat': return BOATS[s.boatLevel] ?? null;
    case 'rod': return RODS[s.rodLevel] ?? null;
    case 'grill': return GRILL_UPGRADES[s.grillLevel] ?? null;
    case 'juicer': return s.hasJuicer ? null : JUICER;
  }
}

/** Buy it. False, with nothing changed, when there is none or it can't be paid for. */
export function buyGear(s: GameState, kind: GearKind): boolean {
  const next = nextGear(s, kind);
  if (!next || s.money < next.cost) return false;
  s.money -= next.cost;
  if (kind === 'boat') s.boatLevel += 1;
  else if (kind === 'rod') s.rodLevel += 1;
  else if (kind === 'grill') s.grillLevel = GRILL_UPGRADES[s.grillLevel].level;
  else s.hasJuicer = true;
  return true;
}

export type PurchaseId = GearKind | 'truck' | 'smoothie' | 'sushi' | 'bar' | 'pot';
export const PURCHASE_IDS: PurchaseId[] = [...GEAR_KINDS, 'truck', 'smoothie', 'sushi', 'bar', 'pot'];

const more = (next: number, now: number): string => `${Math.round((next / now - 1) * 100)}%`;
const range = (tip: { min: number; max: number }): string => `$${tip.min}-${tip.max}`;

/** What gets better, in one line. Null once there is no next level to buy. */
export function benefitOf(s: GameState, id: PurchaseId): string | null {
  switch (id) {
    case 'boat': { const next = BOATS[s.boatLevel]; return next ? `Holds ${next.capacity} slots, up from ${s.boat.capacity}.` : null; }
    case 'rod': {
      const now = s.rod, next = RODS[s.rodLevel];
      return next ? `Steers ${more(next.steerSpeed, now.steerSpeed)} and reels ${more(next.reelMult, now.reelMult)} faster. Line ${more(next.tensionMult, now.tensionMult)} stronger.` : null;
    }
    case 'grill': { const next = GRILL_UPGRADES[s.grillLevel]; return next ? `Cooks ${next.slots} fish at once, up from ${s.grill.slots}.` : null; }
    case 'juicer': return `Every guest you serve tips ${range(JUICE_TIP)} for a glass.`;
    case 'truck': return `Fish sells for ${more(TRUCK.fishPriceFactor, 1)} more`;
    case 'smoothie': return `${range(SMOOTHIE_STATION.tip)} tip on every plate`;
    case 'sushi': return `Fish sells for ${more(SUSHI.priceFactor, 1)} more`;
    case 'bar': return `${range(DRINK_TIP)} tip for each drink`;
    case 'pot': return `A pot holds up to $${Math.max(...POT_HAULS.perfect.map(lootValue))} of crab, lobster and shrimp.`;
  }
}
