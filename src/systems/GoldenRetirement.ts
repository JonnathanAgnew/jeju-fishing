// Life after sailing home. The rules only: every word and price a player sees lives with the ending's own files.
import { ALL_FISH, LEGENDARY, speciesById, type FishTier } from '../config/fishData';
import { CARDS, cardById, QUIET_LEGENDARY, SLOW_TIDE, type Card, type Wish } from '../config/quietData';
import { SMALL_PLATE_ID } from '../config/sushiData';
import type { GameState } from '../state/GameState';
import { careToday } from './CatCare';
import { daySeed, seeded } from './Weather';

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

/** All of this is for a save that has sailed, and it never ends. */
export const sailedHome = (s: Pick<GameState, 'oldBox'> | null): boolean => s?.oldBox === 'sailed';

// ---------- slow tide ----------

export const slowTideOn = (s: GameState): boolean => sailedHome(s) && s.slowTide;
export function setSlowTide(s: GameState, on: boolean): void { if (sailedHome(s)) s.slowTide = on; }
/** No room for another fish: a day with no clock holds only so many. */
export const boatFull = (s: GameState): boolean => slowTideOn(s) && s.caught.length >= SLOW_TIDE.fish;

export const legendaryChance = (s: GameState): number => (sailedHome(s) ? QUIET_LEGENDARY : LEGENDARY.chance);

// ---------- wishes ----------

const SALT = 90;
const owns = (s: GameState, at: Extract<Wish, { kind: 'place' }>['at']): boolean => at === 'grill' || (at === 'truck' ? s.truckOwned : s.sushiOwned);

/** Whether today has everything this wish needs. Fish wishes always do: see wishedFish(). */
export function canGrant(s: GameState, w: Wish): boolean {
  if (w.kind === 'place') return owns(s, w.at);
  if (w.kind === 'favorite') return s.cravings.length > 0;
  if (w.kind === 'serve') return s.capacity >= w.count;
  if (w.kind === 'cook') return s.capacity >= w.tier;
  return true;
}

/** This morning's card, the same one all day. Cards that aren't in the album come first. */
export function todaysCard(s: GameState): Card | null {
  if (!sailedHome(s)) return null;
  const { postcards: p } = s, now = p.day === s.day ? cardById(p.wish) : undefined;
  if (now) return now;
  const able = CARDS.filter((c) => c.id !== p.wish && canGrant(s, c.wish)), fresh = able.filter((c) => !p.album.some((a) => a.id === c.id));
  const pool = fresh.length ? fresh : able, next = pool[Math.floor(seeded(daySeed(s.day, SALT))() * pool.length)];
  s.postcards = { ...p, day: s.day, wish: next.id, granted: false };
  return next;
}

/** Today's wish while it is still open. */
function openWish(s: GameState): Wish | null {
  const p = s.postcards;
  return sailedHome(s) && p.day === s.day && !p.granted ? cardById(p.wish)?.wish ?? null : null;
}

/** The species a new fish in this band has to be, so that a wished-for one is always in the water. */
export function wishedFish(s: GameState, tier: FishTier, swimming: readonly string[]): string | undefined {
  const w = openWish(s);
  if (!w || (w.kind !== 'land' && w.kind !== 'heavy')) return undefined;
  return speciesById(w.species).tier === tier && !swimming.includes(w.species) ? w.species : undefined;
}

function grant(s: GameState): true {
  const p = s.postcards, id = p.wish!;
  s.postcards = { ...p, granted: true, album: p.album.some((a) => a.id === id) ? p.album : [...p.album, { id, day: s.day }] };
  return true;
}

/** A fish is aboard and counted. True when it grants today's wish. */
export function wishAtSea(s: GameState, fish: { species: string; tier: FishTier }, kg: number): boolean {
  const w = openWish(s);
  const ok = w?.kind === 'land' ? fish.species === w.species
    : w?.kind === 'heavy' ? fish.species === w.species && kg > w.kg
      : w?.kind === 'haul' ? s.caught.length >= w.count
        : w?.kind === 'favorite' && s.craves(fish);
  return ok && grant(s);
}

/** The kitchen has closed, and the day hasn't turned yet. True when the night granted today's wish. */
export function wishAtNight(s: GameState): boolean {
  const w = openWish(s), dishes = s.served.filter((p) => p.payout > 0), fish = dishes.filter((p) => ALL_FISH.some((f) => f.id === p.species));
  const ok = w?.kind === 'cook' ? fish.some((p) => p.tier === w.tier)
    : w?.kind === 'serve' ? dishes.length >= w.count
      : w?.kind === 'perfect' ? dishes.some((p) => p.accuracy >= 1 && p.species !== SMALL_PLATE_ID)
        : w?.kind === 'place' ? dishes.length > 0 && s.tonightLocation === w.at
          : w?.kind === 'pet' && careToday(s).pet;
  return ok && grant(s);
}

// ---------- keepsakes ----------

export function buyKeepsake(s: GameState, id: keyof Keepsakes, cost: number): boolean {
  if (!sailedHome(s) || s.keepsakes[id] || s.money < cost) return false;
  s.money -= cost;
  s.keepsakes[id] = true;
  return true;
}

// ---------- saves ----------

const whole = (v: unknown, max: number) => { const n = Math.floor(Number(v)); return n > 0 ? Math.min(max, n) : 0; };
const fields = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {});

/** The three saved fields. A save that hasn't sailed keeps none of them. */
export function sanitizeQuiet(raw: { slowTide?: unknown; postcards?: unknown; keepsakes?: unknown }, sailed: boolean, today: number): Pick<GameState, 'slowTide' | 'postcards' | 'keepsakes'> {
  if (!sailed) return { slowTide: false, postcards: emptyPostcards(), keepsakes: emptyKeepsakes() };
  const p = fields(raw.postcards), k = fields(raw.keepsakes), day = whole(p.day, Number.MAX_SAFE_INTEGER);
  const album: PostcardState['album'] = [];
  for (const a of Array.isArray(p.album) ? p.album.map(fields) : []) {
    const known = typeof a.id === 'string' && cardById(a.id), on = whole(a.day, today);
    if (known && on && !album.some((b) => b.id === known.id)) album.push({ id: known.id, day: on });
  }
  const wish = typeof p.wish === 'string' && day <= today ? cardById(p.wish) : undefined;
  return {
    slowTide: raw.slowTide === true,
    postcards: { day: wish ? day : 0, wish: wish?.id ?? null, granted: !!wish && p.granted === true, album },
    keepsakes: { trim: k.trim === true, hat: k.hat === true, lanterns: k.lanterns === true },
  };
}
