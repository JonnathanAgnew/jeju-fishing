// How many fish each depth band holds, when a caught one is replaced, and the promise that today's favorites
// (Taste of the Day) never run out. FishingScene moves and draws the fish; this decides which ones to add.
import { GAME_WIDTH } from '../config/gameConfig';
import { FAVORITES, FISH, FISH_TIERS, RESPAWN_DELAY, type FishTier } from '../config/fishData';
import type { FishView } from './RivalBoat';

/** 'swim' comes in from the side; 'fade' appears in view, away from the hook (fadeInSpot). */
export interface Arrival { tier: FishTier; how: 'swim' | 'fade'; }

/** One of the band's own fish that the hook could catch right now. */
export const hookable = (f: FishView): boolean => !f.hooked && !f.legendary && !f.festival && !f.away;

/** True while a fish is past the side of the screen, where the hook can't go. */
export const offSide = (x: number): boolean => x < 0 || x > GAME_WIDTH;

/** Move a fish sideways. Most swim off one side and come back on the other; favorites turn around in view. */
export function swimAlong(f: { x: number; dir: 1 | -1 }, distance: number, favorite: boolean): void {
  f.x += f.dir * distance;
  if (favorite) {
    if (f.x < 12) f.dir = 1;
    else if (f.x > GAME_WIDTH - 12) f.dir = -1;
  } else if (f.x < -40) f.x = GAME_WIDTH + 30;
  else if (f.x > GAME_WIDTH + 40) f.x = -30;
}

export class FishStock {
  /** Fish each band goes back to. */
  private readonly full: Record<FishTier, number>;
  private due: { tier: FishTier; left: number }[] = [];

  /** `lucky`: extra fish that belong to one tier's band all day. */
  constructor(readonly favorites: readonly FishTier[], lucky?: { tier: FishTier; extra: number }) {
    this.full = Object.fromEntries(FISH_TIERS.map((t) => [t, FISH[t].perBand + (this.isFavorite(t) ? FAVORITES.extra : 0)])) as Record<FishTier, number>;
    if (lucky) this.full[lucky.tier] += lucky.extra;
  }

  isFavorite(tier: FishTier): boolean { return this.favorites.includes(tier); }

  /** Fish the band holds when it's full. */
  size(tier: FishTier): number { return this.full[tier]; }

  /** One more fish belongs to this band from now on (sea conditions, weather). */
  grow(tier: FishTier): void { this.full[tier] += 1; }

  /** A fish was landed, by the player or a rival: its replacement is on the way. */
  taken(tier: FishTier): void {
    this.due.push({ tier, left: this.isFavorite(tier) ? FAVORITES.respawnDelay : RESPAWN_DELAY[tier] });
  }

  /** Advance by one frame. Returns the fish to add now. Call it after anything that hooks, lands or loses a fish. */
  update(dt: number, fish: readonly FishView[]): Arrival[] {
    const out: Arrival[] = [];
    for (const d of this.due) d.left -= dt;
    const ready = this.due.filter((d) => d.left <= 0);
    this.due = this.due.filter((d) => d.left > 0);
    for (const { tier } of ready) {
      const here = fish.filter((f) => f.tier === tier && !f.legendary && !f.festival).length + out.filter((a) => a.tier === tier).length;
      if (here < this.full[tier]) out.push({ tier, how: 'swim' });
    }
    for (const tier of this.favorites) {
      const short = FAVORITES.min - fish.filter((f) => f.tier === tier && hookable(f)).length;
      for (let i = 0; i < short; i++) {
        const swimming = out.findIndex((a) => a.tier === tier && a.how === 'swim');
        if (swimming >= 0) out.splice(swimming, 1);
        else {
          const next = this.due.findIndex((d) => d.tier === tier);
          if (next >= 0) this.due.splice(next, 1);
        }
        out.push({ tier, how: 'fade' });
      }
    }
    return out;
  }
}

/** Where a fish fades in: inside the band, in the part of it on screen if enough shows, and clear of the hook. */
export function fadeInSpot(
  band: { top: number; bottom: number }, view: { top: number; bottom: number }, hook: { x: number; y: number }, rng: () => number = Math.random,
): { x: number; y: number } {
  let top = Math.max(band.top, view.top + 16), bottom = Math.min(band.bottom, view.bottom - 16);
  if (bottom - top < 24) ({ top, bottom } = band);
  const y = top + rng() * (bottom - top), margin = 24;
  for (let i = 0; i < 12; i++) {
    const x = margin + rng() * (GAME_WIDTH - margin * 2);
    if (Math.hypot(x - hook.x, y - hook.y) >= FAVORITES.fadeInGap) return { x, y };
  }
  return { x: hook.x < GAME_WIDTH / 2 ? GAME_WIDTH - margin : margin, y };
}
