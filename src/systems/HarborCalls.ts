// What the Harbor's dock says without being opened: whether a new upgrade is in reach, where tonight is served, and what on
// the pier is calling today. Also the week ahead for the Activities sheet.
import { FULL_BAR } from '../config/barData';
import { DERBY_EVERY } from '../config/derbyData';
import { HARBOR_WEEK, SPOT_NAMES } from '../config/harborData';
import { SMOOTHIE_STATION, TRUCK } from '../config/truckData';
import { state } from '../state/GameState';
import { festivalOn } from './Festivals';
import { GEAR_KINDS, nextGear, type PurchaseId } from './HarborShop';
import { derbyOpen, isUnlocked, nextTrapCost, ordersActivity, PIER_UNLOCKS, trapsReady, unlockDay } from './PierActivities';
import { sushiNeeds } from './SushiCounter';
import { cupOpen, isCupDay } from './VolleyballCup';

/** Everything on the Upgrades tab that can be paid for right now. */
export function inReach(): PurchaseId[] {
  const s = state, pot = nextTrapCost(), can = (cost: number) => s.money >= cost;
  const found: PurchaseId[] = GEAR_KINDS.filter((k) => { const next = nextGear(s, k); return next !== null && can(next.cost); });
  if (!s.truckOwned && can(TRUCK.cost)) found.push('truck');
  if (s.truckOwned && !s.hasSmoothieStation && can(SMOOTHIE_STATION.cost)) found.push('smoothie');
  if (!s.sushiOwned && sushiNeeds(s) === null) found.push('sushi');
  if (s.sushiOwned && !s.hasFullBar && can(FULL_BAR.cost)) found.push('bar');
  if (isUnlocked('traps') && pot !== null && can(pot) && !trapsReady()) found.push('pot');
  return found;
}

export const tonightSpot = (): string => SPOT_NAMES[state.tonightLocation];

/** What on the pier would be missed by sailing now. Empty on a quiet day. */
export function pierCalls(): string[] {
  const festival = festivalOn(state.day), calls: string[] = [];
  if (trapsReady()) calls.push('Your pots are ready to haul');
  if (ordersActivity().tone === 'hot') calls.push('Special Orders are waiting');
  if (cupOpen(state)) calls.push('Volleyball tournament today');
  if (isUnlocked('derby') && derbyOpen()) calls.push('Derby day');
  if (festival) calls.push(`Tonight: ${festival.def.name}`);
  return calls;
}

export type PierEventKind = 'festival' | 'cup' | 'derby' | 'pots' | 'opens';
export interface PierEvent { kind: PierEventKind; text: string }
export interface PierDay { day: number; events: PierEvent[] }

/** Today and the days after it, with what each one brings. */
export function weekAhead(): PierDay[] {
  const t = state.crabTraps, haul = t.deployed ? Math.max(state.day, t.deployedDay + 1) : null;
  return Array.from({ length: HARBOR_WEEK }, (_, i) => {
    const day = state.day + i, festival = festivalOn(day), events: PierEvent[] = [];
    if (festival) events.push({ kind: 'festival', text: festival.def.name });
    if (isCupDay(day)) events.push({ kind: 'cup', text: 'Volleyball Cup' });
    if (day % DERBY_EVERY === 0 && day >= unlockDay('derby')) events.push({ kind: 'derby', text: 'Casting Derby' });
    if (day === haul) events.push({ kind: 'pots', text: 'Haul your pots' });
    for (const u of PIER_UNLOCKS) if (u.day === day && i > 0) events.push({ kind: 'opens', text: `${u.name} opens` });
    return { day, events };
  });
}
