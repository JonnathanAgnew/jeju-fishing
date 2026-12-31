// Weather events on top of the day's Sea Condition: which one a day gets, when it starts, and what it does.
// The day number seeds the roll, so a reloaded morning gets the same weather and nothing needs saving.
// Fair play: an event never touches the clock, the line or the catch, and one that comes due mid-fight waits.
import { FOG_TIP, WEATHER, WEATHER_EVENTS, weatherById, type WeatherDef, type WeatherId } from '../config/weatherData';
import type { FishTier } from '../config/fishData';

export type Rng = () => number;

/** A small seeded generator (mulberry32). */
export function seeded(seed: number): Rng {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The seed for one day's rolls of one kind. */
export const daySeed = (day: number, salt: number): number => Math.imul(day + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b);

export interface WeatherPlan {
  id: WeatherId;
  /** Seconds left on the clock when it starts (WEATHER.startLeft). */
  startLeft: number;
}

/** Today's event, or null on a clear day. */
export function weatherForDay(day: number): WeatherPlan | null {
  if (day < WEATHER.firstDay) return null;
  const r = seeded(daySeed(day, 1));
  if (r() >= WEATHER.chance) return null;
  const def = WEATHER_EVENTS[Math.min(WEATHER_EVENTS.length - 1, Math.floor(r() * WEATHER_EVENTS.length))];
  const [lo, hi] = WEATHER.startLeft;
  return { id: def.id, startLeft: lo + r() * (hi - lo) };
}

/** What the sea is doing this frame. */
export interface WeatherEffects {
  swimMult: number;
  fogRadius: number | null;
  fogCatch: boolean;
  hookDrift: number;
  liftBands: number;
  fightChaos: number;
  visibility: number;
}

export const CALM: Readonly<WeatherEffects> = Object.freeze({ swimMult: 1, fogRadius: null, fogCatch: false, hookDrift: 0, liftBands: 0, fightChaos: 1, visibility: 1 });

export type WeatherPhase = 'clear' | 'warning' | 'active' | 'over';

/** One day's weather, run on the day's clock. */
export class WeatherDay {
  phase: WeatherPhase = 'clear';
  /** Seconds it has been running. */
  activeFor = 0;

  constructor(public plan: WeatherPlan | null) {}

  /** Debug: bring `id` in now, after the usual warning. */
  force(id: WeatherId, clockLeft: number): void {
    this.plan = { id, startLeft: clockLeft > 0 ? Math.max(0, clockLeft - WEATHER.warning) : clockLeft - WEATHER.warning };
    this.phase = 'clear';
    this.activeFor = 0;
  }

  get def(): WeatherDef | null { return this.plan ? weatherById(this.plan.id) ?? null : null; }

  /**
   * Advance by one frame of the day's clock. `fighting` holds back an event that is due, so it never starts mid-fight;
   * it then starts on the first frame after, and still runs its full time. Returns what changed this frame.
   */
  update(dt: number, clockLeft: number, fighting: boolean): 'warning' | 'started' | 'ended' | null {
    const def = this.def;
    if (!def || !this.plan) return null;
    if (this.phase === 'clear' && clockLeft <= this.plan.startLeft + WEATHER.warning) { this.phase = 'warning'; return 'warning'; }
    if (this.phase === 'warning' && clockLeft <= this.plan.startLeft && !fighting) { this.phase = 'active'; this.activeFor = 0; return 'started'; }
    if (this.phase === 'active') {
      this.activeFor += dt;
      if (this.activeFor >= def.duration) { this.activeFor = def.duration; this.phase = 'over'; return 'ended'; }
    }
    return null;
  }

  /** Seconds until it starts while the pill counts down (0 when it is waiting out a fight), else null. */
  countdown(clockLeft: number): number | null {
    return this.phase === 'warning' && this.plan ? Math.max(0, clockLeft - this.plan.startLeft) : null;
  }

  /** Seconds it has left while it runs, else null. */
  get timeLeft(): number | null {
    const def = this.def;
    return this.phase === 'active' && def ? Math.max(0, def.duration - this.activeFor) : null;
  }

  get effects(): Readonly<WeatherEffects> {
    const d = this.def;
    if (this.phase !== 'active' || !d) return CALM;
    return { swimMult: d.swimMult, fogRadius: d.fogRadius, fogCatch: d.fogCatch, hookDrift: d.hookDrift, liftBands: d.liftBands, fightChaos: d.fightChaos, visibility: d.visibility };
  }

  /** Extra fish to spawn the moment it starts. */
  get extraFish(): FishTier[] { return this.def?.extraFish ?? []; }

  /** How far the sky has turned, 0-1: it builds through the warning and clears once it ends. */
  sky(clockLeft: number): number {
    if (this.phase === 'warning') return 0.6 * (1 - (this.countdown(clockLeft) ?? 0) / WEATHER.warning);
    if (this.phase === 'active') return Math.min(1, 0.6 + this.activeFor * 0.4);
    return 0;
  }
}

/** Flat tip for a sea fog catch: a share of the dish's list price, on top of the plate and never multiplied. Unpaid plates earn none. */
export function fogTip(listPrice: number, platePay: number): number {
  return platePay > 0 ? Math.round(listPrice * FOG_TIP) : 0;
}
