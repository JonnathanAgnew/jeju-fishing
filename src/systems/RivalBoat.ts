// Rival boats on race days: which rival comes, which fish it goes after, when it lands one, and who won.
// A rival never takes a fish the player has hooked, never takes a Legendary, and never empties a band below
// RIVAL_RACE.minPerBand, or one of today's favorite bands below FAVORITES.min. Losing a race costs nothing; a win pays once.
import { RIVAL_BOATS, RIVAL_RACE, type RivalBoatDef } from '../config/rivalBoatData';
import { RIVALS } from '../config/rivalData';
import { FAVORITES, FISH_TIERS, speciesById, type FishTier } from '../config/fishData';
import type { CaughtFish, GameState } from '../state/GameState';
import { daySeed, seeded, type Rng } from './Weather';

/** Index into RIVAL_BOATS of the rival out today, or null when there's no race. */
export function raceOnDay(day: number): number | null {
  const n = day - RIVAL_RACE.firstDay;
  if (n < 0 || n % RIVAL_RACE.every !== 0) return null;
  return (n / RIVAL_RACE.every) % RIVAL_BOATS.length;
}

/** The rival's place in RIVALS (the leaderboard and its ratings). */
export const leaderboardIndex = (race: number): number => RIVALS.findIndex((r) => r.name === RIVAL_BOATS[race].name);

/** What the rival needs to know about a fish in the water. */
export interface FishView { id: number; tier: FishTier; species: string; hooked: boolean; legendary: boolean; /** Here for a festival, on top of the band's own fish. */ festival?: boolean; /** Can't be hooked right now: it just broke free, or it's off to the side. */ away?: boolean; }

export class RivalBoat {
  readonly def: RivalBoatDef;
  /** Id of the fish it's after, or null. */
  target: number | null = null;
  /** What it has landed today, in $ at list price. */
  value = 0;
  readonly landed: string[] = [];
  private t = 0;
  /** What the player had, in $, when it packed up. Null while it is still out. */
  private metAt: number | null = null;

  constructor(readonly race: number, private readonly rng: Rng) { this.def = RIVAL_BOATS[race]; }

  static forDay(day: number, race: number): RivalBoat { return new RivalBoat(race, seeded(daySeed(day, 2))); }

  get gone(): boolean { return this.metAt !== null; }

  /** Go home for the day. The race stands as it is now, whatever the player lands later. */
  packUp(playerValue: number): void {
    this.metAt ??= playerValue;
    this.target = null;
  }

  /** The player's side of the race: what they have now, or had when it left. */
  raceValue(playerValue: number): number { return this.metAt ?? playerValue; }

  /** A fish it may take right now. `counts` holds only fish the player could still catch. */
  private canTake(f: FishView, counts: Record<FishTier, number>, favorites: readonly FishTier[]): boolean {
    const [lo, hi] = this.def.tiers;
    return !f.hooked && !f.legendary && !f.festival && f.tier >= lo && f.tier <= hi && counts[f.tier] > (favorites.includes(f.tier) ? FAVORITES.min : RIVAL_RACE.minPerBand);
  }

  /**
   * One frame of fishing. Retargets when its fish is hooked or no longer allowed, and lands a target it has been after
   * for catchEvery seconds, so the marker always shows a fish before it's taken. Returns the id of the fish it landed,
   * which the caller takes out of the water.
   */
  update(dt: number, fish: FishView[], favorites: readonly FishTier[] = []): number | null {
    if (this.gone) return null;
    const counts = Object.fromEntries(FISH_TIERS.map((t) => [t, 0])) as Record<FishTier, number>;
    for (const f of fish) if (!f.hooked && !f.legendary && !f.festival && !f.away) counts[f.tier] += 1;
    const current = fish.find((f) => f.id === this.target);
    if (!current || !this.canTake(current, counts, favorites)) {
      const options = fish.filter((f) => this.canTake(f, counts, favorites));
      this.target = options.length ? options[Math.min(options.length - 1, Math.floor(this.rng() * options.length))].id : null;
      this.t = 0;
    }
    const got = fish.find((f) => f.id === this.target);
    if (!got) return null;
    this.t += dt;
    if (this.t < this.def.catchEvery) return null;
    this.t = 0;
    this.target = null;
    this.value += speciesById(got.species).price;
    this.landed.push(got.species);
    return got.id;
  }
}

/** What the player's catch is worth at list price. */
export const catchValue = (caught: CaughtFish[]): number => caught.reduce((s, f) => s + speciesById(f.species).price, 0);

export interface RaceResult { won: boolean; prize: number; }

/**
 * Settle today's race at the day's end. A win pays the prize into the jar, shows on tonight's receipt and keeps that
 * rival's rating from rising tonight (GameState.rivalBeatenTonight). It pays once a day however often the day's end
 * runs. A loss changes nothing.
 */
export function settleRace(s: GameState, race: number, playerValue: number, rivalValue: number): RaceResult {
  const def = RIVAL_BOATS[race];
  if (playerValue <= rivalValue) return { won: false, prize: 0 };
  s.rivalBeatenTonight = leaderboardIndex(race);
  if (s.rivalRaces.lastDay === s.day) return { won: true, prize: 0 };
  s.rivalRaces.wins[race] += 1;
  s.rivalRaces.lastDay = s.day;
  s.money += def.prize;
  s.totalEarned += def.prize;
  s.ledger.milestoneBounties.push({ title: `Out-fished ${def.name}`, cash: def.prize });
  return { won: true, prize: def.prize };
}
